# Database & Prisma Migration Guide — IT Student Resource Portal

This document details the existing Prisma migration-chain defects discovered in the baseline audit, the safe forward index migration created in this upgrade, Neon PgBouncer pooling configuration, and step-by-step procedures for staging and production without risking existing user or resource data.

> **STRICT SAFETY WARNING:**  
> - **NEVER** run `npx prisma migrate reset` against production.  
> - **NEVER** rewrite or delete the historical migration files (`20260813151524_init` or `20260821222100_rename_email_and_add_fields`) while production `_prisma_migrations` tracks their checksums.  
> - Always create a **Neon Branch** (instant copy-on-write snapshot) before running any migration against production.

---

## 1. Existing Migration-Chain Defects (Baseline Audit Finding DB-02)

Inspection of `backend/prisma/migrations/` established:

| Migration Directory | What It Contains | Defect |
|---|---|---|
| `20260813151524_init` | Creates `ResourceType` enum, `Subject`, `Resource`, and initial indexes. | Does **NOT** create `Role` enum, `User`, or `JuniorProfile`. |
| `20260821222100_rename_email_and_add_fields` | Runs `ALTER TABLE "User" RENAME COLUMN "email" TO "gsuiteEmail"` and `ALTER TABLE "JuniorProfile" ADD COLUMN ...`. | Assumes `User` and `JuniorProfile` already exist (previously pushed via `prisma db push`). Running `prisma migrate deploy` on a **fresh empty database** fails immediately on this migration! |

---

## 2. New Assets Added in This Upgrade

1. **Non-Destructive Forward Index Migration**  
   `backend/prisma/migrations/20261205000000_add_performance_indexes/migration.sql`
   - Uses `CREATE INDEX IF NOT EXISTS` exclusively (zero table drops, zero column alterations, zero data modification).
   - Adds B-tree composite/sort indexes aligned with `schema.prisma`:
     - `Subject("semester", "name")`
     - `Resource("createdAt")`
     - `Resource("subjectId", "createdAt")`
     - `Resource("type", "createdAt")`
     - `User("role", "createdAt")`
   - Enables PostgreSQL `pg_trgm` (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`) and creates GIN trigram indexes on search columns:
     - `Subject.name`, `Subject.code`
     - `Resource.title`, `Resource.description`
     - `JuniorProfile.fullName`, `JuniorProfile.city`, `JuniorProfile.state`, `JuniorProfile.hostel`

2. **Idempotent Fresh-Database Bootstrap Script**  
   `backend/prisma/baseline_bootstrap.sql`
   - Creates `ResourceType`, `Role`, `Subject`, `Resource`, `User`, `JuniorProfile`, unique constraints, and foreign keys idempotently (`IF NOT EXISTS` / `duplicate_object` guards).
   - Enables clean staging and disaster-recovery provisioning without rewriting production migration history.

---

## 3. Recommended Neon PostgreSQL Connection Pooling Configuration

Configure both URLs in **Render Dashboard → Environment Variables** (never commit credentials):

- **`DATABASE_URL` (Pooled — Neon `-pooler` host, PgBouncer transaction mode):**
  ```text
  postgresql://<user>:<password>@<ep-host>-pooler.<region>.aws.neon.tech/<dbname>?sslmode=require&pgbouncer=true&connection_limit=10&pool_timeout=20
  ```
- **`DIRECT_URL` (Direct — non-pooler host, used automatically by Prisma CLI for migrations):**
  ```text
  postgresql://<user>:<password>@<ep-host>.<region>.aws.neon.tech/<dbname>?sslmode=require
  ```

### Explicit Assumptions for `connection_limit=10`
- Assumes **1 Render Starter/Standard Web Service** (0.5–1 vCPU, 512 MB–2 GB RAM) and **Neon Free/Launch** compute (0.25–2 CU, supporting ~100–400+ pooled client connections via Neon PgBouncer).
- If you scale horizontally to `N` Render replicas, ensure `N × connection_limit` remains comfortably below your Neon PgBouncer client connection cap (e.g., 3 replicas × `connection_limit=8` = 24 connections).
- `backend/src/config/db.ts` now runs `validateDatabasePoolingConfig()` on startup and logs non-secret warnings if `-pooler` is detected without `pgbouncer=true` or `connection_limit`.

---

## 4. Safe Production Migration Procedure (Manual Verification Required)

Before applying `20261205000000_add_performance_indexes` to production, perform these exact steps:

### Step 1: Create a Neon Safety Branch (Zero-Downtime Backup)
1. Open **Neon Console → Branches → Create Branch** from `main` named `pre-index-migration-backup`.
2. Also create a throwaway staging branch `staging-migration-test` from `main`.

### Step 2: Test on the Neon Staging Branch First
Point your local terminal temporarily to the **staging branch** URLs (`DIRECT_URL` / `DATABASE_URL` of `staging-migration-test`, NEVER production) and run:
```bash
cd backend
npx prisma migrate status
```

Inspect the output carefully:
- **Case A (Both historical migrations already marked applied):**
  `20261205000000_add_performance_indexes` is listed as pending. Run:
  ```bash
  npx prisma migrate deploy
  ```
- **Case B (`_prisma_migrations` table is missing or `20260821222100` is unrecorded because `db push` was used previously):**
  Do **NOT** run `migrate deploy` yet (it would try to re-run `20260813151524_init` and fail on existing tables). Instead, verify in Neon SQL Editor that `Subject`, `Resource`, `User.gsuiteEmail`, and `JuniorProfile.photoDriveLink` already exist, then baseline the two historical migrations as applied **without executing them**:
  ```bash
  npx prisma migrate resolve --applied 20260813151524_init
  npx prisma migrate resolve --applied 20260821222100_rename_email_and_add_fields
  npx prisma migrate status
  # Now only 20261205000000_add_performance_indexes should be pending:
  npx prisma migrate deploy
  ```

### Step 3: Verify Query Plans on Staging (`EXPLAIN ANALYZE`)
Adding indexes does **not** automatically guarantee PostgreSQL uses them on tiny tables (the planner rightly chooses Sequential Scan when a table has only a few dozen rows) or for very short 1–2 character `ILIKE` terms. Verify plans in Neon SQL Editor on a staging branch loaded with realistic row counts (e.g., 500+ resources / 500+ juniors):
```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, type, "subjectId", "createdAt"
FROM "Resource"
WHERE "subjectId" = '<sample-subject-id>'
ORDER BY "createdAt" DESC, id DESC
LIMIT 21;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, description
FROM "Resource"
WHERE title ILIKE '%algorithm%' OR description ILIKE '%algorithm%'
ORDER BY "createdAt" DESC
LIMIT 21;
```
Look for **Index Scan** / **Bitmap Index Scan** on `Resource_subjectId_createdAt_idx` and `Resource_title_trgm_idx` as data grows.

### Step 4: Apply to Production During a Low-Traffic Window
1. Repeat the exact verified command sequence (`migrate status` → optional `resolve --applied` if Case B → `migrate deploy`) against production during low traffic.
2. Note: Standard `CREATE INDEX` acquires a `SHARE` lock (blocks writes briefly while building, allows reads). On current portal sizes (<50k rows), index builds finish in milliseconds. If tables ever exceed 100k+ rows, build future indexes manually with `CREATE INDEX CONCURRENTLY`.

---

## 5. Provisioning a Brand-New Empty Database (Staging / Disaster Recovery)

Because `20260821222100_rename_email_and_add_fields` cannot run on an empty database, bootstrap a brand-new database with:
```bash
# 1. Create complete baseline schema idempotently
psql "$DIRECT_URL" -f backend/prisma/baseline_bootstrap.sql

# 2. Mark historical pre-baseline migrations as applied
cd backend
npx prisma migrate resolve --applied 20260813151524_init
npx prisma migrate resolve --applied 20260821222100_rename_email_and_add_fields

# 3. Apply all forward migrations cleanly
npx prisma migrate deploy

# 4. (Staging/Dev ONLY — NEVER Production) Optionally run idempotent batched seed
ADMIN_EMAIL="admin@example.edu" ADMIN_PASSWORD="StrongLocalPassword123!" npm run seed
```

---

## 6. Rollback & Recovery Precautions

- **Index Rollback (Safe, Zero Data Loss):** If any new index causes unexpected write overhead or planner regression, drop only the index cleanly without touching table data:
  ```sql
  DROP INDEX IF EXISTS "Resource_title_trgm_idx";
  -- etc.
  ```
- **Full Database Rollback:** Restore from the Neon branch `pre-index-migration-backup` or Neon Point-in-Time Restore (PITR) in the Neon Console.
- **Seed Script Safety:** `backend/prisma/seed.ts` has been repaired (`gsuiteEmail` + batched `createMany`) and is idempotent, but **never execute `npm run seed` against production** (it inserts placeholder Google Drive links for sample courses).
