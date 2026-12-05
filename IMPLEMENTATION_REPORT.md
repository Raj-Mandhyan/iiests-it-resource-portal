# Production Infrastructure Upgrade — Implementation Report

**Repository:** `iiests-it-resource-portal`  
**Git Checkpoint (Pre-Upgrade):** Tag `checkpoint-pre-upgrade` at commit `7637c4f7887894201d1e3429e39717ba9a45b905`  
**Scope:** Redis integration (caching, distributed rate limiting, session caching & JWT revocation), database & Prisma optimization, critical security fixes, backend reliability hardening, frontend request optimization, and automated testing.

> **Capacity Disclaimer:** This upgrade resolves the structural baseline bottlenecks documented in `PRODUCTION_BASELINE_AUDIT.md`, establishing the architecture required to scale toward 1,000–3,000+ simultaneous users. Actual production capacity MUST still be verified empirically via controlled Grafana k6 load testing against staging and live Render/Neon/Redis telemetry.

---

## 1. Summary of Issues Fixed

| Area | Audit ID / Requirement | Resolution Implemented |
|---|---|---|
| **Redis Client & Resilience** | Section 3 | Built single shared `redis` v6 client with controlled connect/disconnect lifecycle, exponential reconnect backoff, strict command timeouts (`1000ms`), redacted logging, cached health probe, and graceful degradation policies (`backend/src/config/redis.ts`). |
| **Cache-Aside & Stampede Protection** | Section 4 | Implemented deterministic, query-isolated, version-namespaced caching with in-process single-flight request coalescing for `GET /api/subjects`, `GET /api/subjects/:id`, `GET /api/subjects/:id/resources`, `GET /api/resources`, `GET /api/resources/:id`, and `GET /api/resources/stats` (`backend/src/config/cache.ts`). |
| **Atomic Cache Invalidation** | Section 4.3 | All Subject and Resource `POST`/`PUT`/`DELETE` mutations atomically increment Redis namespace version keys (`portal:v:subjects`, `portal:v:resources`), invalidating all filtered/paginated/detail/stats keys in O(1) without blocking `KEYS *` scans. |
| **Distributed Rate Limiting & Proxy IP** | Section 5 / SEC-06 | Replaced in-memory limiters with `ResilientRedisRateLimitStore` (`rate-limit-redis` + local `MemoryStore` outage fallback), added limiters for `login`, `register`, `change-password`, `publicRead`, `search`, and `adminMutation`, standardized 429 + `Retry-After` headers, and added configurable `TRUST_PROXY_HOPS` + verified proxy-secret extraction (`backend/src/middleware/rateLimit.middleware.ts`). |
| **JWT Revocation & Session Cache** | Section 6 | Added unique `jti` + `issuedAtMs` to JWTs, Redis-backed logout JTI revocation, password-change/deletion `revoked_before` revocation + cookie rotation, short-lived minimal user cache (`180s` TTL), and fail-closed HTTP `503` revocation policy when Redis is configured but unreachable (`backend/src/services/session.service.ts`). |
| **DB Pooling & Migrations & Indexes** | Section 7.1–7.3 | Added non-secret startup pooling diagnostics (`validateDatabasePoolingConfig`), transaction timeouts (`DB_TX_OPTIONS`), forward non-destructive B-tree + `pg_trgm` GIN index migration (`20261205000000_add_performance_indexes`), and fresh-DB bootstrap SQL (`backend/prisma/baseline_bootstrap.sql`) without modifying previously applied production migrations. |
| **Pagination** | Section 7.4 | Implemented validated offset & cursor pagination (`default=20`, `max=100`) on `GET /api/resources`, `GET /api/subjects`, `GET /api/subjects/:id`, `GET /api/subjects/:id/resources`, `GET /api/admins`, and `GET /api/admin/juniors`, plus updated frontend pagination UI. |
| **Query Optimization** | Section 7.5 | Parallelized `getResourceStats` (reduced 3 sequential queries to 2 parallel), parallelized `getResourcesBySubjectId` and `getSubjectById`, eliminated redundant `findUnique` pre-checks on updates/deletes, reduced `changePassword` user lookup to `{ passwordHash }`, and consolidated `register` to an atomic nested `user.create`. |
| **Security Fixes** | Section 8 (SEC-01..06) | Fixed `GET /api/admins` (`where: { role: 'ADMIN' }`), atomic Serializable `deleteAdmin` with role check, strict `http://`/`https://` & HTTPS Google Drive URL validation, valid 60-char bcrypt dummy hash, sanitized production error handler, `sameSite: 'lax'` cookie policy, strict production CORS + CSRF Origin middleware, CUID validation on admin routes, input length caps, and `AdminLayout` `role === 'ADMIN'` check. |
| **Frontend Optimization** | Section 9 | Introduced centralized `AuthProvider` (1 `/api/auth/me` call on app boot instead of per-route polling & admin duplicates), removed `GET /api/health` from homepage, fixed broken `/subjects` retry button, added `AbortController` search cancellation, optimized `CursorTrail` to stop `requestAnimationFrame` when idle (eliminating `getComputedStyle`), and replaced auth hard reloads with client-side navigation. |
| **Backend Reliability & Proxy Config** | Section 10 & 12 | Added `compression`, JSON body limits, HTTP server `keepAliveTimeout`/`headersTimeout`/`requestTimeout`, per-request timeout guard, cached `/api/health` + zero-I/O `/api/health/live`, and environment-driven `frontend/next.config.ts` (failing Vercel builds cleanly if `BACKEND_URL` is missing). |
| **Seed Script Repair** | Section 11 | Updated `backend/prisma/seed.ts` to use `gsuiteEmail` and batched `createMany` inside a transaction (~90+ queries reduced to 4–5 queries, preserving idempotency). |

---

## 2. Complete Inventory of Files Changed / Created

### Backend Created
- `backend/src/config/redis.ts` — Shared Redis client, startup/shutdown lifecycle, timeouts, redacted logging, cached health check.
- `backend/src/config/cache.ts` — Centralized `CACHE_TTL`, deterministic SHA-256 query hashing, versioned `CacheKeys`, `getOrSetCache` with single-flight coalescing, `invalidateCatalogCache`.
- `backend/src/middleware/rateLimit.middleware.ts` — `ResilientRedisRateLimitStore`, `resolveTrustProxyHops`, `extractClientIp`, and 6 pre-configured rate limiters.
- `backend/src/middleware/csrf.middleware.ts` — Allowed origin parser + CSRF `Origin`/`Referer`/`Sec-Fetch-Site` protection on mutating routes.
- `backend/src/services/session.service.ts` — JWT `jti` signing, cookie options, Redis JTI & `revoked_before` revocation, short-lived user session cache.
- `backend/src/utils/pagination.helper.ts` — Validated cursor & offset pagination parser and response metadata builder.
- `backend/prisma/migrations/20261205000000_add_performance_indexes/migration.sql` — Safe forward B-tree & `pg_trgm` GIN index migration.
- `backend/prisma/baseline_bootstrap.sql` — Idempotent bootstrap SQL for fresh staging/DR databases.
- `backend/vitest.config.ts` — Vitest configuration.
- `backend/tests/helpers/fakeRedis.ts` — Isolated in-memory fake Redis with TTL and Lua rate-limit emulation.
- `backend/tests/redis-cache-and-rate-limit.test.ts` — Redis connection, caching, expiry, invalidation, isolation, rate-limit persistence, proxy IP & outage tests.
- `backend/tests/auth-security-and-api.test.ts` — API integration tests for cache invalidation, JWT logout/password-change revocation, Redis outage fallback, security fixes, and pagination validation.

### Backend Modified
- `backend/package.json` (+ `package-lock.json`) — Added `redis`, `rate-limit-redis`, `compression` (runtime) and `@types/compression`, `vitest`, `supertest`, `@types/supertest` (dev); added `npm test` script.
- `backend/prisma/schema.prisma` — Added B-tree composite/sort indexes on `Subject`, `Resource`, and `User`.
- `backend/prisma/seed.ts` — Repaired `gsuiteEmail` field reference and batched seeding with `createMany`.
- `backend/src/config/db.ts` — Added `DB_TX_OPTIONS` and `validateDatabasePoolingConfig()`.
- `backend/src/utils/validation.helper.ts` — Added `INPUT_LIMITS`, `isValidHttpUrl`, HTTPS-only `isValidGoogleDriveUrl`, `isAllowedRegistrationDomain`, `exceedsMaxLength`.
- `backend/src/middleware/auth.middleware.ts` — Integrated JWT revocation check + Redis minimal user session cache.
- `backend/src/middleware/error.middleware.ts` — Production error sanitization, Prisma pool/connectivity 503 handling, JSON syntax/size error handling.
- `backend/src/controllers/subject.controller.ts` — Caching, invalidation, pagination, query parallelization, length limits.
- `backend/src/controllers/resource.controller.ts` — Caching, invalidation, pagination, parallelized stats & subject-resources, strict HTTPS Drive validation.
- `backend/src/controllers/auth.controller.ts` — Valid 60-char bcrypt dummy hash, JTI signing & logout revocation, password-change revocation + cookie rotation, atomic nested registration, protocol/length validation.
- `backend/src/controllers/admin.controller.ts` — SEC-01 `role: 'ADMIN'` filter, atomic Serializable `deleteAdmin`, pagination, immediate session revocation on deletion.
- `backend/src/controllers/profile.controller.ts` — Strict URL protocol & length validation, transactional update optimization, auth cache invalidation on name change.
- `backend/src/routes/auth.routes.ts`, `subject.routes.ts`, `resource.routes.ts`, `admin.routes.ts`, `profile.routes.ts`, `health.routes.ts` — Wired distributed rate limiters, admin CUID validation, and cached `/api/health` + `/api/health/live`.
- `backend/src/app.ts` & `backend/src/server.ts` — Added `compression`, strict CORS, CSRF middleware, request/server timeouts, Redis startup/shutdown, and DB pooling diagnostics.
- `backend/.env.example` — Documented pooled/direct DB params, Redis vars, proxy hops, security flags, TTLs, and rate limits; removed unused `ADMIN_SETUP_KEY`.

### Frontend Created & Modified
- `frontend/context/AuthContext.tsx` (Created) — Centralized single-fetch session state provider.
- `frontend/components/SubjectResourcesClient.tsx` (Created) — Cursor-paginated resource loader for `/subjects/[id]`.
- `frontend/next.config.ts` & `frontend/.env.example` — Environment-driven `BACKEND_URL` rewrite destination (fails fast on Vercel if unconfigured).
- `frontend/types/index.ts` & `frontend/lib/api.ts` — Pagination types, `AbortSignal`, 15s timeout, transient GET retry, selective HTTP caching.
- `frontend/app/layout.tsx` & `frontend/components/NavbarClient.tsx` — Wrapped app in `AuthProvider`, eliminated per-route `/api/auth/me` polling.
- `frontend/components/CursorTrail.tsx` — Idle animation pause, zero `getComputedStyle` on `mousemove`, live `prefers-reduced-motion` support.
- `frontend/app/page.tsx` — Removed `GET /api/health` from homepage; direct subjects load with `AbortController`.
- `frontend/app/subjects/page.tsx` — Fixed retry button, added `AbortController`, added pagination UI.
- `frontend/app/subjects/[id]/page.tsx` — Initial page-1 SSR (`limit=20`) + `SubjectResourcesClient` cursor pagination.
- `frontend/app/login/page.tsx`, `register/page.tsx`, `profile/page.tsx` — AuthContext sync, client-side navigation, strict `http://`/`https://` URL validation & safe rendering.
- `frontend/app/admin/layout.tsx`, `admin/login/page.tsx`, `admin/admins/page.tsx`, `admin/subjects/page.tsx`, `admin/resources/page.tsx`, `admin/juniors/page.tsx` — Consumed `AuthContext`, enforced `role === 'ADMIN'` in `AdminLayout`, added pagination controls, blocked unsafe link schemes in `admin/juniors`.

---

## 3. Redis Caching, Rate Limiting & Session Architecture

### Cache Key Design & TTLs (`backend/src/config/cache.ts`)
All catalog keys embed O(1) namespace versions (`sv` = `portal:v:subjects`, `rv` = `portal:v:resources`, defaulting to `'0'`):

| Endpoint | Cache Key Pattern | Default TTL | Env Override |
|---|---|---|---|
| `GET /api/subjects` | `portal:subjects:v{sv}:r{rv}:list:{sha256_16}` | 600s (10m) | `CACHE_TTL_SUBJECTS_LIST` |
| `GET /api/subjects/:id` | `portal:subjects:v{sv}:r{rv}:detail:{id}:{sha256_16}` | 420s (7m) | `CACHE_TTL_SUBJECT_DETAIL` |
| `GET /api/subjects/:id/resources` | `portal:resources:v{rv}:s{sv}:subject:{id}:{sha256_16}` | 240s (4m) | `CACHE_TTL_RESOURCES_LIST` |
| `GET /api/resources` | `portal:resources:v{rv}:s{sv}:list:{sha256_16}` | 240s (4m) | `CACHE_TTL_RESOURCES_LIST` |
| `GET /api/resources/:id` | `portal:resources:v{rv}:s{sv}:item:{id}` | 600s (10m) | `CACHE_TTL_RESOURCE_DETAIL` |
| `GET /api/resources/stats` (Admin only) | `portal:admin:stats:v{sv}:r{rv}` | 120s (2m) | `CACHE_TTL_ADMIN_STATS` |
| User auth cache (`requireAuth`) | `portal:auth:user:{userId}` | 180s (3m) | `CACHE_TTL_USER_SESSION` |
| Logout JTI revocation | `portal:auth:revoked_jti:{jti}` | Remaining JWT TTL + 60s | — |
| User-wide revocation cutoff | `portal:auth:revoked_before:{userId}` | 24h + 120s | — |

### Rate-Limiting Policies (`backend/src/middleware/rateLimit.middleware.ts`)
| Limiter | Endpoints | Window / Max | Key | Outage Fallback |
|---|---|---|---|---|
| `loginLimiter` | `POST /api/auth/login` | 15m / 10 | `ip:<clientIp>` | Local `MemoryStore` |
| `registerLimiter` | `POST /api/auth/register` | 15m / 5 | `ip:<clientIp>` | Local `MemoryStore` |
| `changePasswordLimiter` | `POST /api/auth/change-password` | 15m / 5 | `user:<userId>` | Local `MemoryStore` |
| `publicReadLimiter` | Public `GET` subjects/resources | 1m / 180 | `ip:<clientIp>` | Local `MemoryStore` |
| `searchLimiter` | Public `GET` with `?search=` | 1m / 60 | `ip:<clientIp>` | Local `MemoryStore` |
| `adminMutationLimiter` | Admin & profile `POST`/`PUT`/`DELETE` | 1m / 60 | `user:<userId>` | Local `MemoryStore` |

---

## 4. Build, Validation & Test Results (Actually Executed)

| Check | Command | Result |
|---|---|---|
| Prisma Schema Validation | `cd backend && npx prisma validate` | **PASSED** (`The schema at prisma\schema.prisma is valid`) |
| Backend TypeScript & Prisma Client Build | `cd backend && npm run build` | **PASSED** (0 TypeScript errors; Prisma Client generated) |
| Seed Script TypeScript Verification | `cd backend && npx tsc --noEmit ... prisma/seed.ts` | **PASSED** (0 errors) |
| Backend Automated Test Suite (Vitest + Supertest) | `cd backend && npm test` | **PASSED — 2/2 test files, 18/18 tests passed** (covering all 13 Redis/cache/rate-limit/revocation/outage scenarios + proxy IP isolation + SEC-01..04 + pagination validation) |
| Frontend TypeScript Check | `cd frontend && npx tsc --noEmit` | **PASSED** (0 errors) |
| Frontend Next.js 16 Production Build | `cd frontend && npm run build` | **PASSED** (14/14 static pages + dynamic `/subjects/[id]` compiled cleanly) |

*(Note: Live end-to-end tests against a running local PostgreSQL/Redis server or production services were NOT executed per strict rules — production data and production env vars were untouched.)*

---

## 5. Known Limitations & Operator Actions Required Before Production Deploy

1. **Set `BACKEND_URL` in Vercel Dashboard (Production AND Preview):** `frontend/next.config.ts` now intentionally fails Vercel builds if `BACKEND_URL` is missing so preview deployments never silently mutate production.
2. **Verify `TRUST_PROXY_HOPS` in Render Logs:** Default in production is `1` (safe against direct-to-Render `X-Forwarded-For` spoofing). Inspect incoming `X-Forwarded-For` headers in Render logs from Vercel rewrites before setting `TRUST_PROXY_HOPS=2` — or better, migrate the backend to a dedicated API subdomain (`api.<domain>`) to eliminate the double-proxy hop altogether.
3. **Update Production `DATABASE_URL` in Render Dashboard:** Add `?sslmode=require&pgbouncer=true&connection_limit=10&pool_timeout=20` (tuned to your Render instance and Neon CU tier).
4. **Apply Database Index Migration Carefully:** Run `npx prisma migrate status` and follow `DATABASE_MIGRATION_GUIDE.md` before applying `20261205000000_add_performance_indexes` to production.
5. **Run Staging `EXPLAIN ANALYZE` & Grafana k6 Load Tests:** Index effectiveness and 1,000–3,000 user throughput must be validated empirically in staging once observability (OpenTelemetry + Prometheus + Grafana) is added in the next phase.
