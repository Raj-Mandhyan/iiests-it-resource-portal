# Production Infrastructure Baseline Audit — IT Student Resource Portal

**Audit Date:** 2026-12-05  
**Repository:** `iiests-it-resource-portal` (Branch: `main`, Commit: `7637c4f`)  
**Scope:** Read-only baseline audit of source code, Prisma schema/migrations, configuration, and local build manifests prior to infrastructure scaling and observability implementation.  
**Target Scale Objective:** 1,000+ simultaneous users comfortably; 3,000+ simultaneous users without crashes or severe degradation; 5,000+ future target.

> **Audit Methodology & Ground-Truth Discipline**  
> Every finding in this document distinguishes between **Verified from Code/Local Artifacts** and **Unverified / Requires Dashboard or Runtime Telemetry**. No source files were modified, no packages were installed, no production queries or load tests were executed, and no secrets or credentials are exposed.

---

## 1. Executive Summary

### Critical Architectural Correction
Before examining bottlenecks, the most important finding of this baseline audit is that **the actual production architecture differs materially from the assumed architecture**:

| Dimension | Assumed Context | Verified Reality (from Codebase) |
|---|---|---|
| **Backend Runtime** | Next.js API Routes / Serverless Functions | **Standalone persistent Express.js v4.19.2 server** (`backend/src/server.ts`, `backend/src/app.ts`). There are **zero** Next.js API routes (`frontend/app/api/` does not exist) and **zero** Next.js Server Actions (`'use server'`). |
| **Render Usage** | "May be used for some services" | **Confirmed primary backend host.** `frontend/next.config.ts` hardcodes an external rewrite proxy forwarding all `/api/:path*` traffic to `https://iiests-it-resource-portal.onrender.com/api/:path*`. |
| **Vercel Role** | Full-stack hosting (Frontend + API) | **Frontend static shell host, reverse proxy for `/api/*`, and SSR host for one dynamic route (`/subjects/[id]`).** |
| **File Storage** | Unconfirmed | **No object storage or file upload pipeline.** All PDFs and profile photos are external Google Drive links (`fileUrl`, `photoDriveLink`). |
| **Caching / Redis / Workers** | Not yet integrated | **Confirmed absent.** Zero Redis, zero in-memory response caching, zero `Cache-Control` headers on APIs, `cache: 'no-store'` hardcoded on all frontend fetches, and zero background workers/queues. |

### Overall Readiness Verdict
In its current baseline state, **this architecture is NOT ready for 1,000–3,000 simultaneous users**. Even before accounting for unverified Render/Vercel/Neon plan ceilings, code-level inspection identifies severe structural bottlenecks that will cause rapid saturation and cascading failures under moderate-to-high concurrency:

1. **Single-Origin Proxy + Persistent Express Bottleneck:** Every API request traverses `Browser → Vercel Edge Rewrite → Single Render Node.js Process → Neon PostgreSQL`. If Render is running on a Free or Starter tier (requiring dashboard confirmation), a single CPU-constrained Node.js instance running pure-JS `bcryptjs`, uncached SQL queries, and uncompressed unbounded JSON responses will become the primary saturation point—and on Free tier, cold spin-down (30–60s) will break user sessions and time out Vercel rewrites.
2. **Zero Caching Across All Layers + Request Amplification:** Every visit to `/` fires 3 API calls (`GET /api/auth/me` via `NavbarClient`, `GET /api/health` running `SELECT 1`, and `GET /api/subjects` running a relational `_count` query). Every single client-side route navigation re-fires `GET /api/auth/me`, which executes a `prisma.user.findUnique()` query for every authenticated user. Every `/subjects/[id]` page view invokes a dynamic Vercel Serverless Function with `cache: 'no-store'`.
3. **Database & Connection Pooling Risks:** Local `backend/.env` connects to a Neon `-pooler` hostname **without** `?pgbouncer=true` or explicit `connection_limit` / `pool_timeout` parameters (production Render env vars must be verified). All list endpoints (`GET /api/resources`, `GET /api/subjects`, `GET /api/admins`, `GET /api/admin/juniors`) lack pagination and return unbounded result sets. Additionally, Prisma migration history is broken (`User` and `JuniorProfile` have no `CREATE TABLE` migration), blocking clean disaster recovery or staging provisioning via `prisma migrate deploy`.
4. **Rate-Limiting Proxy Mismatch (`trust proxy = 1`) & Security Gaps:** Express sets `app.set('trust proxy', 1)`, which is likely misconfigured for the two-hop `Vercel Rewrite → Render Proxy → Express` chain, risking collapsing all users onto shared proxy IP buckets for `express-rate-limit` on `/api/auth/login` and `/api/auth/register`. Critical security issues also exist: `GET /api/admins` leaks all users (including juniors), `validateUrl()` permits `javascript:` URIs rendered into `<a href>` on `/profile` and `/admin/juniors`, raw internal error messages leak to clients in production, and the login timing-attack dummy bcrypt hash is malformed (31 characters instead of 60).

---

## 2. Verified Current Architecture

### 2.1 Frontend Architecture (`frontend/`)
- **Framework:** Next.js `16.3.0`, React `19.2.8`, React DOM `19.2.8`, Tailwind CSS `v4`, TypeScript `5` (`frontend/package.json`).
- **Routing Paradigm:** Next.js App Router (`frontend/app/`). Zero Pages Router routes, zero API route handlers (`app/api/` absent), zero Server Actions (`'use server'` absent), zero Next.js Middleware (`middleware.ts` / `proxy.ts` absent).
- **Rendering Split (verified from source and `frontend/.next/routes-manifest.json` + `prerender-manifest.json`):**
  - **Static HTML shell + Client-Side Rendering (CSR) (`'use client'`):** 11 pages (`/`, `/subjects`, `/login`, `/register`, `/profile`, `/admin`, `/admin/login`, `/admin/subjects`, `/admin/resources`, `/admin/admins`, `/admin/juniors`). Note: `frontend/app/admin/signup/` is an empty directory.
  - **Dynamic Server-Side Rendering (SSR):** 1 route — `/subjects/[id]` (`frontend/app/subjects/[id]/page.tsx`), an async Server Component calling `api.getSubject(id)` with `cache: 'no-store'`.
- **Global Layout Components (`frontend/app/layout.tsx`):**
  - `CursorTrail` (`frontend/components/CursorTrail.tsx`): Full-viewport `<canvas>` particle animation mounted on every page.
  - `NavbarClient` (`frontend/components/NavbarClient.tsx`): Sticky navigation bar + slide-out drawer that calls `api.getMe()` inside `useEffect(..., [pathname])` on every route change.
  - Google Fonts (`Geist`, `Geist_Mono`) loaded via `next/font/google`.
- **API Client (`frontend/lib/api.ts`):**
  - Browser runtime resolves base URL to `process.env.NEXT_PUBLIC_API_URL || '/api'` (relative `/api`, routed via Vercel rewrites to Render).
  - Server runtime (used by `/subjects/[id]`) resolves base URL to `${process.env.BACKEND_URL}/api` if `BACKEND_URL` is defined, otherwise falls back to `NEXT_PUBLIC_API_URL || '/api'` (which fails in Node.js SSR if relative!).
  - Every request hardcodes `cache: 'no-store'` and `credentials: 'include'`.

### 2.2 Backend Architecture (`backend/`)
- **Runtime & Framework:** Persistent Node.js HTTP server (`backend/src/server.ts`) running Express `4.19.2` compiled from TypeScript `5.5.4` (`dist/server.js`), hosted on Render (`https://iiests-it-resource-portal.onrender.com`).
- **Middleware Stack (`backend/src/app.ts`):**
  1. `app.set('trust proxy', 1)`
  2. `helmet()` (default security headers)
  3. `cors({ origin: ..., credentials: true })`
  4. `express.json()` (default 100 KB limit)
  5. `cookieParser()`
  6. Route-level `express-rate-limit` (`loginLimiter`, `registerLimiter` in `backend/src/routes/auth.routes.ts` ONLY)
  7. Global `errorHandler` (`backend/src/middleware/error.middleware.ts`)
- **API Routers Mounted in `backend/src/app.ts`:**
  - `/api/health` (`health.routes.ts`)
  - `/api/auth` (`auth.routes.ts`)
  - `/api/admins` AND `/api/admin` (dual-mounted to the same `admin.routes.ts`!)
  - `/api/profile` (`profile.routes.ts`)
  - `/api/subjects` (`subject.routes.ts`)
  - `/api/resources` (`resource.routes.ts`)
- **Authentication & Authorization (`backend/src/middleware/auth.middleware.ts`, `backend/src/controllers/auth.controller.ts`):**
  - Password hashing: `bcryptjs` (pure JS, salt rounds = `10`).
  - Session tokens: Stateless HS256 JWT (`jsonwebtoken`, 24h expiry, signed with `SESSION_SECRET`), stored in an `httpOnly` cookie named `token` (`secure: true`, `sameSite: 'none'` in production; `sameSite: 'lax'` in dev).
  - Session verification: `requireAuth` verifies the JWT signature and then executes `prisma.user.findUnique({ where: { id: decoded.id } })` on **every** authenticated request.
  - Authorization: `requireAdmin` checks `req.user.role === 'ADMIN'`.
- **Database Access & Prisma Configuration:**
  - Prisma `5.18.0` (`@prisma/client` + `prisma` CLI) targeting PostgreSQL (`backend/prisma/schema.prisma`).
  - Single global `PrismaClient` instance in `backend/src/config/db.ts`.
  - Graceful shutdown hooks (`SIGTERM`, `SIGINT`) call `server.close()` and `prisma.$disconnect()` with a 10s force-exit timer (`backend/src/server.ts`).
- **External Integrations & File Storage:**
  - **Google Drive / Google Docs:** External hyperlinks only. Resource PDFs (`Resource.fileUrl`) open in a new tab via `<a href={fileUrl}>`. Junior profile photos (`JuniorProfile.photoDriveLink`) are rewritten client-side to `https://drive.google.com/uc?export=view&id=<fileId>` and rendered via raw `<img>` tags in `frontend/app/profile/page.tsx`.
  - **Google Fonts:** Self-hosted at build time by `next/font/google`.
- **Caching & Background Processing:**
  - **Caching:** None (no Redis, no in-memory cache, no CDN `Cache-Control` headers, `cache: 'no-store'` on frontend).
  - **Background Processing:** None (no cron jobs, queues, webhooks, or worker processes in repository).

### 2.3 Serverless vs. Persistent Compute Classification

| Operation / Component | Execution Model | Host | Justification / Notes |
|---|---|---|---|
| Static HTML shells & JS/CSS bundles (`/`, `/subjects`, `/login`, `/register`, `/profile`, `/admin/*`) | Static CDN Assets | Vercel Edge Network | Verified in `frontend/.next/prerender-manifest.json` (`compute: "static"`). |
| `/subjects/[id]` page SSR | **Serverless Function (Dynamic SSR)** | Vercel Functions | Async Server Component calling `api.getSubject(id)` with `cache: 'no-store'`. |
| `/api/:path*` reverse proxy | **Edge Rewrite / Proxy** | Vercel Edge Network | Configured in `frontend/next.config.ts` (`rewrites()`). Proxies HTTP to Render. |
| Express REST API (`/api/health`, `/api/auth/*`, `/api/subjects/*`, `/api/resources/*`, `/api/profile`, `/api/admin*`) | **Persistent Compute (Long-lived Node.js Process)** | Render Web Service | `app.listen(PORT)` in `backend/src/server.ts`; holds in-memory `express-rate-limit` store and persistent Prisma connection pool. |
| PostgreSQL Query Execution & Connection Pooling | Managed Serverless Postgres + PgBouncer | Neon PostgreSQL | Compute autoscales/suspends depending on Neon plan (requires dashboard verification). |
| PDF & Profile Photo Delivery | Third-Party SaaS | Google Drive | Direct browser requests; zero server proxy bandwidth. |

---

## 3. Infrastructure Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["User Browser (Students / Admins)"]
        SPA["Next.js 16 Client App<br/>(CSR Pages + NavbarClient + CursorTrail)"]
        IMG["<img> Hotlink & <a> External Links"]
    end

    subgraph Vercel["Vercel (Currently Hobby Plan — Confirm in Dashboard)"]
        CDN["Vercel Edge CDN<br/>Static HTML Shells & JS/CSS Chunks<br/>(847 KB total raw chunks)"]
        Rewrite["Next.js External Rewrite Proxy<br/>/api/:path* → onrender.com/api/:path*<br/>(Hardcoded in next.config.ts)"]
        SSR["Vercel Serverless Function (Node.js)<br/>Dynamic SSR: /subjects/[id]<br/>(cache: 'no-store')"]
    end

    subgraph Render["Render Web Service (Plan & Region Unverified)"]
        RProxy["Render Reverse Proxy / Load Balancer"]
        Express["Persistent Express.js Server (Node.js)<br/>• helmet(), cors(), express.json()<br/>• trust proxy = 1<br/>• In-memory express-rate-limit (login/register only)<br/>• bcryptjs (CPU-bound, cost 10)<br/>• JWT + DB user lookup on every auth call"]
        Prisma["Prisma Client v5.18.0 Singleton<br/>(Default Pool Size — Unspecified)"]
    end

    subgraph Neon["Neon PostgreSQL (Plan & Region Unverified)"]
        Pooler["Neon Connection Pooler (PgBouncer)<br/>DATABASE_URL (-pooler)<br/>(Local .env missing pgbouncer=true)"]
        Direct["Neon Direct Endpoint<br/>DIRECT_URL (Migrations Only)"]
        PG[("PostgreSQL Primary<br/>Tables: Subject, Resource,<br/>User, JuniorProfile")]
    end

    subgraph External["External Third-Party Services"]
        GDrive["Google Drive / Docs<br/>(PDF Resources + Profile Photos<br/>via uc?export=view)"]
    end

    SPA -- "1. Static page/chunk requests" --> CDN
    SPA -- "2. /api/* fetch (cache: no-store, credentials: include)<br/>Home: /auth/me + /health + /subjects<br/>Nav: /auth/me on every route change" --> Rewrite
    SPA -- "3. Direct navigation to /subjects/[id]" --> SSR
    SSR -- "4. Server-side fetch (BACKEND_URL/api/subjects/:id)<br/>cache: no-store" --> RProxy
    Rewrite -- "5. Proxied HTTP request<br/>(Double-proxy hop: Vercel → Render)" --> RProxy
    RProxy --> Express
    Express --> Prisma
    Prisma -- "6. SQL Queries (Unindexed sorts, ILIKE, unbounded reads)" --> Pooler
    Pooler --> PG
    Direct -. "prisma migrate deploy (BROKEN chain)" .-> PG
    IMG -- "7. Direct PDF open & hotlinked avatar img" --> GDrive
```

---

## 4. Vercel Audit

### 4.1 Configuration Verified from Code & Local Build Artifacts

| Aspect | Verified State | Evidence |
|---|---|---|
| **Framework & Build** | Next.js `16.3.0` (`next build`), App Router, Tailwind CSS v4 (`@tailwindcss/postcss`), TypeScript `5`. No `vercel.json` in repository. | `frontend/package.json`, repository root tree |
| **Root Directory** | Monorepo layout (`frontend/` and `backend/`). Vercel project must be configured with Root Directory = `frontend` (dashboard verification required). | Repository directory layout |
| **External API Rewrites** | Hardcoded rewrite: `/api/:path*` → `https://iiests-it-resource-portal.onrender.com/api/:path*`. No staging/preview environment override (previously used `process.env.BACKEND_URL` before commit `af447f2`). | `frontend/next.config.ts:L4-L12`, `git show af447f2` |
| **Serverless Functions** | Only **1 dynamic SSR route** exists: `/subjects/[id]` (`frontend/app/subjects/[id]/page.tsx`). Zero API route functions (`app/api/` does not exist). | `frontend/.next/routes-manifest.json:L31-L40` |
| **Function Regions / Memory / Max Duration** | **None specified in code.** No `vercel.json`, no `export const maxDuration`, no `export const preferredRegion`, no `export const runtime` anywhere in `frontend/`. | Codebase search across `frontend/` |
| **Edge vs. Node.js Execution** | No `export const runtime = 'edge'` and no `middleware.ts`/`proxy.ts`. `/subjects/[id]` defaults to Vercel **Node.js Serverless Runtime**; `/api/:path*` rewrite executes on Vercel's **Edge Routing Layer**. | `frontend/app/subjects/[id]/page.tsx`, `frontend/next.config.ts` |
| **Static vs. Dynamic Routes** | 11 routes prerendered as static HTML shells (`compute: "static"`, `initialRevalidateSeconds: false`); 1 dynamic SSR route (`/subjects/[id]`). | `frontend/.next/prerender-manifest.json` |
| **CDN & API Caching Headers** | **None configured.** `headers: []` in `routes-manifest.json`. `next.config.ts` defines no `headers()`. Frontend `fetchJson()` forces `cache: 'no-store'`. | `frontend/next.config.ts`, `frontend/lib/api.ts:L27`, `frontend/.next/routes-manifest.json:L15` |
| **Image Optimization** | **Unused.** Zero imports of `next/image` across the entire frontend. `next.config.ts` has no `images.remotePatterns`. Profile photos use raw `<img>` tags pointing to Google Drive. | Pattern search; `frontend/app/profile/page.tsx:L368` |
| **Middleware Execution** | **None.** No `middleware.ts` or `proxy.ts` exists. Auth guarding is purely client-side (`AdminLayout`, `Profile`). | Repository file list |

### 4.2 Configuration Requiring Vercel Dashboard Verification
The repository contains no `vercel.json` or `.vercel/project.json`. The following **cannot be verified from code** and must be inspected manually in the Vercel Dashboard:
1. Actual **Root Directory** setting (`frontend`) and Node.js runtime version.
2. Whether `BACKEND_URL` is configured in Vercel Environment Variables (critical: without it, SSR on `/subjects/[id]` fails because `getApiBaseUrl()` falls back to relative `/api`).
3. Configured **Function Region** (default is `iad1` US East on Hobby) vs. Render region and Neon region (cross-region latency risk!).
4. Actual **Function Max Duration** and **Fluid Compute** status.
5. Current **Fast Origin Transfer**, **Edge Requests**, **Function Invocations**, and **Function Duration (GB-hrs)** consumption metrics.

### 4.3 Plan-Specific Limits Requiring Confirmation (Vercel Hobby)
Exact quotas evolve and depend on account state; confirm current Hobby plan limits in Vercel Billing & Usage documentation/dashboard:
- Hobby plan is restricted to **non-commercial / personal usage** and carries strict monthly caps on **Edge Requests**, **Fast Origin Transfer / Bandwidth**, **Serverless Function Invocations**, **Function Active CPU / Duration**, and **External Rewrite Proxy Timeout** (historically 10s–60s depending on plan/Fluid Compute; if Render Free tier sleeps for 30–50s, Vercel rewrites will return `504 Gateway Timeout`).
- **Concurrency & Cold-Start Implications:**
  - Because `/subjects/[id]` has no `generateStaticParams()` and no ISR (`revalidate`), every student clicking a subject triggers a Vercel Serverless Function invocation → synchronous HTTP call to Render → Neon query. Under 1,000–3,000 concurrent students opening subject pages simultaneously (e.g., before an exam), Vercel will scale out Serverless Functions concurrently (subject to Hobby concurrency limits) and **funnel all concurrent SSR requests into the single Render instance**, creating a thundering herd against Render and Neon.
  - Because `frontend/next.config.ts` hardcodes the production Render URL, Vercel Preview deployments also hit production Render and production Neon data!

### 4.4 Vercel Audit Issues

#### [V-01] Hardcoded Production Render Rewrite Destination in `next.config.ts`
- **Issue Description:** `/api/:path*` is hardcoded to `https://iiests-it-resource-portal.onrender.com/api/:path*`, removing environment separation and adding a Vercel-to-Render proxy hop to every API request.
- **Evidence:** `frontend/next.config.ts:L4-L12`
- **Severity:** **High**
- **Potential Impact:** (1) All API traffic consumes Vercel Edge Requests and Fast Origin Transfer quota; (2) Preview/branch deployments mutate production data; (3) Introduces a two-proxy chain (`Vercel → Render`) that interferes with client IP detection (`trust proxy = 1`); (4) Subject to Vercel rewrite proxy timeout if Render is slow or cold-starting.
- **Recommended Resolution:** Restore environment-driven destination (`process.env.BACKEND_URL`), or route API calls to a custom API subdomain (`api.<domain>`) with same-site cookies (`Domain=.<domain>; SameSite=Lax`) to eliminate Vercel proxy hop overhead and quota burn.
- **Verification:** Verifiable through code; proxy latency/timeout behavior requires runtime monitoring.

#### [V-02] Dynamic Uncached SSR on `/subjects/[id]` + Fragile `BACKEND_URL` Fallback
- **Issue Description:** `/subjects/[id]` runs uncached server-side rendering (`cache: 'no-store'`) on every request and relies on `process.env.BACKEND_URL` (which falls back to invalid relative `/api` in Node.js if unset).
- **Evidence:** `frontend/app/subjects/[id]/page.tsx:L9-L11`, `frontend/lib/api.ts:L6-L14, L27`
- **Severity:** **High**
- **Potential Impact:** Every subject page view consumes a Vercel Serverless Function invocation and hits Render + Neon sequentially. Under exam-day spikes (1,000–3,000 users), this multiplies function invocations, cold starts, and backend load unnecessarily for largely static curriculum content.
- **Recommended Resolution:** Convert `/subjects/[id]` to Incremental Static Regeneration (ISR) with `revalidate` (e.g., 300–3600s) and on-demand revalidation on admin mutations, and enforce fail-fast env validation for `BACKEND_URL`.
- **Verification:** Verifiable through code; `BACKEND_URL` presence and invocation counts require Vercel dashboard verification.

---

## 5. Neon PostgreSQL and Prisma Audit

### 5.1 Schema, Models, Relationships & Existing Indexes
Verified from `backend/prisma/schema.prisma`:

| Model | Primary Key | Relations | Unique Constraints | Existing Indexes |
|---|---|---|---|---|
| `Subject` | `id` (`cuid()`) | `1:N` → `Resource` (`onDelete: Cascade`) | None (note: `code` is nullable and NOT unique) | `@@index([semester])` |
| `Resource` | `id` (`cuid()`) | `N:1` → `Subject` (`subjectId`) | None | `@@index([subjectId])`, `@@index([type])` |
| `User` | `id` (`cuid()`) | `1:1` → `JuniorProfile` (`onDelete: Cascade`) | `gsuiteEmail @unique` | Unique index on `gsuiteEmail` only |
| `JuniorProfile` | `id` (`cuid()`) | `1:1` → `User` (`userId`) | `userId @unique` | Unique index on `userId` only |

### 5.2 Prisma Client Instantiation & Connection Pooling Analysis
- **Client Instantiation (`backend/src/config/db.ts`):** Uses a standard module-level / `global.prisma` singleton (`new PrismaClient({ log: ... })`). Because the backend is a **persistent Express server** (not serverless functions), only one `PrismaClient` instance exists per Render container process.
- **Connection Pooling (`backend/prisma/schema.prisma` + local `backend/.env` structural check):**
  - `schema.prisma` correctly separates `url = env("DATABASE_URL")` and `directUrl = env("DIRECT_URL")`.
  - **CRITICAL FINDING (Local `.env` — verify Render production env!):** Safe structural inspection of local `backend/.env` shows:
    - `DATABASE_URL`: `pooler=True` (`-pooler` hostname), `sslmode=True`, **`pgbouncer=False`**, **`connection_limit=False`**, **`pool_timeout=False`**.
    - `DIRECT_URL`: `pooler=False`, `sslmode=True`.
  - **Why this matters:**
    1. **Missing `pgbouncer=true`:** Neon's `-pooler` endpoint runs PgBouncer in **transaction pooling mode**. In Prisma 5.18.0, omitting `?pgbouncer=true` causes Prisma to use PostgreSQL prepared statements over transaction-pooled connections, which can trigger intermittent `ERROR: prepared statement "s0" already exists` or `prepared statement does not exist` failures under concurrent load!
    2. **Unspecified `connection_limit` & `pool_timeout`:** Prisma defaults `connection_limit` to `num_physical_cpus * 2 + 1` and `pool_timeout` to `10` seconds. On shared-host containers (such as Render), `os.cpus()` frequently reports the **underlying host's CPU count** (e.g., 8–32 cores) instead of container cgroup limits (0.1–0.5 vCPU), causing Prisma to open an oversized connection pool (or conversely too small, e.g., 3 connections on 1 vCPU), leading to either Prisma `P2024` pool exhaustion timeouts at low concurrency or Neon connection exhaustion if horizontally scaled.

### 5.3 Query Pattern Analysis, Sequential Queries, N+1 & Batching (`createMany`)

| Location | Query Pattern | Issue / Characteristics |
|---|---|---|
| `auth.middleware.ts:L46` (`requireAuth`) | `prisma.user.findUnique({ where: { id } })` | **Repeated DB Read on EVERY authenticated request** (including `NavbarClient` calling `/api/auth/me` on every page navigation). |
| `resource.controller.ts:L55` (`getResources`) | `prisma.resource.findMany({ include: { subject }, orderBy: { createdAt: 'desc' } })` | **No pagination (`take`/`skip`).** Unindexed `ORDER BY createdAt DESC`. When `search` is passed, executes unindexed `ILIKE '%...%'` on `title` and `description`. When `semester` is passed, joins `Subject`. |
| `resource.controller.ts:L283-L294` (`getResourcesBySubjectId`) | `subject.findUnique` → `resource.findMany` | **2 sequential DB round trips.** No pagination. Unindexed `ORDER BY createdAt DESC` within `subjectId`. |
| `resource.controller.ts:L311-L319` (`getResourceStats`) | `subject.count()` → `resource.count()` → `resource.groupBy()` | **3 sequential DB round trips** (should be `Promise.all` or single SQL query; `resourcesCount` is also derivable by summing `typeGroup`!). |
| `subject.controller.ts:L31` (`getSubjects`) | `prisma.subject.findMany({ include: { _count: { select: { resources: true } } }, orderBy: { name: 'asc' } })` | **No pagination.** Correlated count / join over `Resource` executed on **every homepage load** (`app/page.tsx`) and `/subjects` filter change. Unindexed `ILIKE '%...%'` on `name`/`code`. |
| `subject.controller.ts:L57` (`getSubjectById`) | `prisma.subject.findUnique({ include: { resources: true } })` | Loads **all resources** for a subject unbounded without ordering or pagination. |
| `admin.controller.ts:L13` (`getAdmins`) | `prisma.user.findMany({ orderBy: { createdAt: 'asc' } })` | **Missing `where: { role: 'ADMIN' }`!** Returns EVERY user in the database (including all juniors!) unbounded. |
| `admin.controller.ts:L190` (`getJuniors`) | `prisma.user.findMany({ where: { role: 'JUNIOR', OR: [...] }, include: { juniorProfile: true }, orderBy: { createdAt: 'desc' } })` | **No pagination.** Missing index on `User(role, createdAt)`. Multi-table `ILIKE '%...%'` across 6 columns (`gsuiteEmail`, `name`, `fullName`, `city`, `state`, `hostel`). |
| `admin.controller.ts:L123-L149` (`deleteAdmin`) | `findUnique` → `count({ where: { role: 'ADMIN' } })` → `delete` | **3 sequential DB queries outside a transaction.** Race condition can allow deleting the last administrator; also does not verify `targetUser.role === 'ADMIN'`. |
| `profile.controller.ts:L83-L232` (`updateProfile`) | `requireAuth` (`user.findUnique`) → `juniorProfile.findUnique` → `$transaction([user.update, juniorProfile.update(include: user)])` | **4 sequential DB queries** per profile update, re-fetching `User` twice. |
| `auth.controller.ts:L252-L297` (`register`) | `user.findUnique` → `bcrypt.hash` → `$transaction([user.create, juniorProfile.create])` | Good: bcrypt runs **outside** the transaction (preventing long-running DB locks). Could use nested `user.create({ data: { ..., juniorProfile: { create: ... } } })` to reduce transaction round trips from 2 to 1. |
| `auth.controller.ts:L365-L388` (`changePassword`) | `requireAuth` (`user.findUnique`) → `user.findUnique` → `bcrypt` → `user.update` | Redundant double `user.findUnique` lookup. |
| `health.routes.ts:L11` (`GET /api/health`) | `prisma.$queryRaw\`SELECT 1\`` | Executed on **every visitor homepage load** (`frontend/app/page.tsx:L23`), generating unnecessary DB traffic and keeping Neon compute permanently awake. |
| `backend/prisma/seed.ts:L209-L283` | Nested `for` loops: `findFirst` + `create`/`update` per subject & resource | **~90+ sequential DB queries; zero `createMany` usage anywhere in codebase.** Furthermore, `seed.ts:L210,L218` still references removed column `email` instead of `gsuiteEmail` (broken script). |

**Note on `createMany` and N+1 Queries:**
- A full codebase search confirms **`createMany` is NOT currently used anywhere in the repository**. The only bulk-insert pattern is `backend/prisma/seed.ts`, which uses nested sequential `for` loops (`findFirst` + `create`/`update`), executing ~90+ sequential queries instead of batched `createMany` / `upsert`.
- Classic ORM N+1 loops (querying inside `.map()` / `for` loops inside HTTP controllers) were **not** found in active API routes; however, **multi-query sequential waterfalls** (`getResourceStats`, `getResourcesBySubjectId`, `deleteAdmin`, `updateProfile`, `updateResource`, `deleteResource`, `updateSubject`, `deleteSubject`) and **request-level repeated reads** (`requireAuth` + `NavbarClient`) are pervasive.

### 5.4 Missing Indexes & Database-Side Measurement Requirements
**Missing indexes verifiable from `schema.prisma` + query patterns:**
1. `Resource(subjectId, createdAt DESC)` — composite index for `GET /api/subjects/:id/resources` (avoids sort step after index scan).
2. `Resource(type, createdAt DESC)` and `Resource(createdAt DESC)` — for `GET /api/resources` default sorting and type filtering.
3. `User(role, createdAt DESC)` — for `GET /api/admin/juniors`, `GET /api/admins` (once fixed), and `deleteAdmin` count.
4. `pg_trgm` GIN indexes on `Subject(name, code)`, `Resource(title, description)`, and `JuniorProfile(fullName, city, state, hostel)` — required if `ILIKE '%search%'` substring search is retained at scale.

**Requires Database-Side Measurement (cannot be established from code alone):**
- Actual row counts and table/index sizes in production Neon PostgreSQL.
- `EXPLAIN (ANALYZE, BUFFERS)` query plans for `getResources`, `getSubjects` (with `_count`), and `getJuniors` search queries.
- `pg_stat_statements` top queries by total execution time, mean latency, and call volume.
- Active/idle connection counts, Neon PgBouncer queue wait times, cache hit ratio (`blks_hit / (blks_hit + blks_read)`), and Neon compute cold-start frequency (`suspend_timeout`).

### 5.5 Neon & Prisma Audit Issues

#### [DB-01] Missing `pgbouncer=true`, `connection_limit`, and `pool_timeout` in `DATABASE_URL` (Local Verified; Verify Production)
- **Issue Description:** Local `backend/.env` uses Neon's `-pooler` host without `?pgbouncer=true`, `connection_limit`, or `pool_timeout`.
- **Evidence:** Local `backend/.env` structural inspection (`pooler=True, pgbouncer=False, conn_limit=False, pool_timeout=False`); `backend/prisma/schema.prisma:L1-L5`; `backend/src/config/db.ts:L8-L10`.
- **Severity:** **Critical**
- **Potential Impact:** Prepared-statement collisions under PgBouncer transaction pooling (`prepared statement "s0" already exists`), and either premature Prisma `P2024` pool-timeout errors or Neon connection exhaustion under concurrent traffic.
- **Recommended Resolution:** Verify Render production `DATABASE_URL`; ensure `?sslmode=require&pgbouncer=true&connection_limit=<tuned>&pool_timeout=20` is set according to Render instance vCPU/RAM and Neon CU limits.
- **Verification:** Local `.env` verified; **production Render env vars and Neon pool metrics require manual dashboard verification**.

#### [DB-02] Broken Prisma Migration History (`User` and `JuniorProfile` Missing `CREATE TABLE`)
- **Issue Description:** Migration `20260813151524_init` creates only `Subject` and `Resource`, while `20260821222100_rename_email_and_add_fields` executes `ALTER TABLE "User"` and `ALTER TABLE "JuniorProfile"` without any prior migration creating those tables or the `Role` enum.
- **Evidence:** `backend/prisma/migrations/20260813151524_init/migration.sql`, `backend/prisma/migrations/20260821222100_rename_email_and_add_fields/migration.sql`.
- **Severity:** **Critical** (for Disaster Recovery & CI/CD)
- **Potential Impact:** Running `npm run prisma:migrate:prod` (`prisma migrate deploy`) on a fresh staging, CI, or disaster-recovery database will **immediately fail**, preventing automated recovery or blue/green migrations.
- **Recommended Resolution:** Create a verified baseline migration or reconcile migration history cleanly before staging/DR setup (do NOT run destructive commands against production).
- **Verification:** Verifiable through code.

#### [DB-03] Unbounded List Queries Across All Collection Endpoints
- **Issue Description:** Zero endpoints implement `take`/`skip` or cursor pagination.
- **Evidence:** `resource.controller.ts:L55, L291`; `subject.controller.ts:L31, L59`; `admin.controller.ts:L13, L190`.
- **Severity:** **High**
- **Potential Impact:** Response payload size, Node.js memory/JSON serialization CPU, Render egress bandwidth, and DB scan time grow linearly with dataset size (`O(N)` per request).
- **Recommended Resolution:** Implement cursor or limit/offset pagination with strict max `limit` caps (e.g., default 20, max 100) on all list endpoints.
- **Verification:** Verifiable through code; actual row counts require DB inspection.

#### [DB-04] Unindexed `ILIKE` Search Queries and Missing Composite/Role Indexes
- **Issue Description:** Substring searches (`contains` + `mode: 'insensitive'`) execute full table/join scans (`ILIKE '%term%'`), and `User.role` / `Resource.createdAt` lack indexes.
- **Evidence:** `backend/prisma/schema.prisma:L19-L82`; `resource.controller.ts:L48-L67`; `subject.controller.ts:L24-L39`; `admin.controller.ts:L172-L203`.
- **Severity:** **Medium** (escalates to **High** as data grows or under search bursts)
- **Potential Impact:** High PostgreSQL CPU utilization and slow query tail latencies under concurrent search traffic.
- **Recommended Resolution:** Add B-tree composite indexes (`Resource(subjectId, createdAt DESC)`, `Resource(type, createdAt DESC)`, `User(role, createdAt DESC)`) and `pg_trgm` GIN indexes for search fields (or PostgreSQL `tsvector` full-text search).
- **Verification:** Missing indexes verifiable through code; actual scan cost requires `EXPLAIN ANALYZE` in Neon.

#### [DB-05] Broken & Unbatched `seed.ts`
- **Issue Description:** `seed.ts` references legacy column `email` (renamed to `gsuiteEmail`) and executes ~90+ sequential `findFirst` + `create`/`update` queries without `createMany`.
- **Evidence:** `backend/prisma/seed.ts:L209-L283`.
- **Severity:** **Low** (Operational / DR blocker)
- **Potential Impact:** Fails to compile/run when bootstrapping fresh environments; slow sequential round trips against remote Neon Postgres.
- **Recommended Resolution:** Update `email` → `gsuiteEmail` and refactor seeding to use batched `createMany({ skipDuplicates: true })` / transactions.
- **Verification:** Verifiable through code.

---

## 6. API Performance Audit

### 6.1 Complete API Endpoint Inventory (18 Endpoints Across 6 Routers)

| Endpoint | Method | Auth / Role | DB Operations per Request | External Deps | Complexity (Inferred) | Pagination | Rate Limit | Caching Opportunity | Timeout / Concurrency Risk |
|---|---|---|---|---|---|---|---|---|---|
| `/api/health` | `GET` | Public | 1 (`SELECT 1`) | None | O(1) | N/A | None | Short TTL (5–15s) or remove from homepage | **High traffic multiplier:** called on every `/` page load! |
| `/api/auth/login` | `POST` | Public | 1 (`user.findUnique`) | None | O(1) + bcrypt cost 10 (~60–150ms CPU) | N/A | 10 req / 15m (in-memory) | None | **Critical:** `bcryptjs` blocks single-threaded event loop under login bursts; proxy IP collision breaks rate limit. |
| `/api/auth/register` | `POST` | Public | 3 (`findUnique` + `$transaction` 2 creates) | None | O(1) + bcrypt cost 10 | N/A | 5 req / 15m (in-memory) | None | **High:** Same bcrypt CPU + proxy IP rate-limit collision risk (class-wide onboarding burst!). |
| `/api/auth/logout` | `POST` | Public | 0 | None | O(1) | N/A | None | None | Low (note: stateless JWT not revoked). |
| `/api/auth/me` | `GET` | `requireAuth` | 1 (`user.findUnique`) | None | O(1) | N/A | None | Client session state + short Redis TTL | **Critical volume:** fired on **every single route navigation** by `NavbarClient` (plus duplicate calls in `AdminLayout`). |
| `/api/auth/change-password` | `POST` | `requireAuth` | 3 (`requireAuth` + `findUnique` + `update`) | None | O(1) + 2× bcrypt ops | N/A | **None!** | None | Medium: Unthrottled bcrypt endpoint (CPU DoS / password brute-force risk). |
| `/api/profile` | `GET` | `requireAuth` | 2 (`requireAuth` + `juniorProfile.findUnique` w/ `user`) | None | O(1) | N/A | None | Short per-user cache | Low–Medium: Redundant user fetch. |
| `/api/profile` | `PUT` | `requireAuth` | 4 (`requireAuth` + `findUnique` + `$transaction` 2 updates) | None | O(1) | N/A | None | Invalidate user cache | Medium: 4 sequential round trips. |
| `/api/subjects` | `GET` | Public | 1 (`subject.findMany` + `_count`) | None | O(S + R) w/ `ILIKE` | **None** | None | **Very High** (CDN + Redis, 5–60 min TTL) | **High:** Called on every `/` visit and `/subjects` filter; uncached DB hit every time. |
| `/api/subjects` | `POST` | `Admin` | 2 (`requireAuth` + `create`) | None | O(1) | N/A | None | Invalidate subjects cache | Low. |
| `/api/subjects/:id` | `GET` | Public | 1 (`subject.findUnique` + `include: resources`) | None | O(R_sub) | **None** | None | **Very High** (ISR + CDN + Redis) | **High:** Called synchronously by Vercel SSR on every `/subjects/[id]` visit. |
| `/api/subjects/:id` | `PUT` | `Admin` | 3 (`requireAuth` + `findUnique` + `update`) | None | O(1) | N/A | None | Invalidate subject cache | Low. |
| `/api/subjects/:id` | `DELETE` | `Admin` | 3 (`requireAuth` + `findUnique` + cascade `delete`) | None | O(R_sub) | N/A | None | Invalidate subject/resource cache | Low. |
| `/api/subjects/:id/resources` | `GET` | Public | 2 sequential (`subject.findUnique` → `resource.findMany`) | None | O(R_sub log R_sub) | **None** | None | **Very High** (CDN + Redis) | Medium: Currently unused by frontend (`api.getSubjectResources` has zero callers), but exposed publicly. |
| `/api/resources` | `GET` | Public | 1 (`resource.findMany` + `subject` join) | None | O(R log R) w/ `ILIKE` | **None** | **None** | **Very High** (CDN + Redis) | **High if exposed/called at scale:** Unbounded full-table read + sort + join. |
| `/api/resources` | `POST` | `Admin` | 3 (`requireAuth` + `subject.findUnique` + `create`) | None | O(1) | N/A | None | Invalidate resources/stats cache | Low. |
| `/api/resources/stats` | `GET` | `Admin` | 4 (`requireAuth` + 3 sequential counts/groupBy) | None | O(S + R) | N/A | None | High (Redis 1–5m TTL) | Medium: 4 sequential queries on admin dashboard load. |
| `/api/resources/:id` | `GET` / `PUT` / `DELETE` | Public (`GET`) / `Admin` (`PUT`/`DELETE`) | 1 (`GET`) / 3–4 (`PUT`/`DELETE`) | None | O(1) | N/A | None | High for `GET` | Low. |
| `/api/admins` & `/api/admin` | `GET` / `POST` / `DELETE /:id` | `Admin` | 2–4 sequential queries | None | O(U) on `GET`! | **None** | None | Low | **Critical Bug:** `GET` omits `where: { role: 'ADMIN' }`, dumping ALL users; `DELETE` lacks transaction & CUID validation; dual-mounted on `/api/admin` and `/api/admins`. |
| `/api/admin/juniors` & `/api/admins/juniors` | `GET` / `DELETE /:id` | `Admin` | 2 (`GET`) / 3 (`DELETE`) | None | O(U) w/ 6-col `ILIKE` | **None** | None | Low | High at large user counts: Unbounded full scan + joins. |

> **Global Express Gaps:** Zero `compression` middleware (gzip/brotli), zero `Cache-Control` response headers on any route, zero `server.requestTimeout` / `server.headersTimeout` tuning, and zero Prisma query timeout (`statement_timeout`).

### 6.2 Deep-Dive Investigation: `/api/resources` and Historical HTTP 429 Responses

You reported that `/api/resources` previously experienced **HTTP 429 (Too Many Requests)** responses. Here is strictly what the **current source code establishes** versus what **cannot be established without historical logs**:

#### Verified Facts from Current Codebase
1. **No application-level rate limiter exists on `/api/resources`:** `express-rate-limit` is imported and applied **only** in `backend/src/routes/auth.routes.ts` (`loginLimiter` on `/api/auth/login` and `registerLimiter` on `/api/auth/register`). `backend/src/routes/resource.routes.ts` and `backend/src/app.ts` have **zero** rate limiting on `/api/resources`.
2. **No React `useEffect` infinite loop currently exists for `/api/resources`:**
   - Searching the entire `frontend/` codebase shows `api.getResources()` is called in **only one file**: `frontend/app/admin/resources/page.tsx:L39`, inside `useEffect(() => { loadData(); }, [])` (empty dependency array, runs once on mount and after explicit create/edit/delete mutations).
   - Public student pages do **not** call `/api/resources`; `/` and `/subjects` call `/api/subjects`, and `/subjects/[id]` calls `/api/subjects/:id`.
3. **No upstream external API calls occur inside `/api/resources`:** `resource.controller.ts` talks strictly to Neon PostgreSQL via Prisma; it never makes server-side HTTP calls to Google Drive or any third-party API.
4. **Proxy Hop Mismatch IS Present in Current Code (`trust proxy = 1`):** `backend/src/app.ts:L20` sets `app.set('trust proxy', 1)` while `frontend/next.config.ts` proxies `/api/*` from Vercel to Render. While this does not currently trigger 429 on `/api/resources` (since no limiter is attached there), it **does** affect `/api/auth/login` and `/api/auth/register` right now—and **if a global `express-rate-limit` middleware existed in an earlier revision prior to commit `b566673`**, this exact two-proxy IP-collapsing bug would have immediately caused widespread HTTP 429 responses on `/api/resources`!

#### Unverified Hypotheses Requiring Historical Production Logs
Because the Git repository only starts at commit `b566673` ("Initial production-ready version", 4 commits total), earlier code revisions and historical platform logs are not in the repository. To identify the exact root cause of past 429s on `/api/resources`, inspect historical logs for:
1. **Previously removed global `express-rate-limit`:** Whether an earlier pre-squash version mounted a global rate limiter in `app.ts` that collided across all users due to `Vercel Rewrite → Render Proxy` IP aggregation (`trust proxy = 1`).
2. **Vercel Edge / Firewall / Hobby Rate Limiting:** Vercel Edge Firewall or Hobby plan rate limits/bot mitigation returning HTTP 429 on `/api/*` rewrite bursts (check Vercel Firewall & Edge Logs for `429` responses and `x-vercel-id` headers).
3. **Render Reverse Proxy / Cloudflare Protection:** Render's edge/Cloudflare layer throttling sudden request spikes originating from Vercel's egress IP ranges (check Render HTTP logs for `429` status codes and response headers such as `cf-ray` or `retry-after`).
4. **Neon PostgreSQL Connection/Rate Limits:** Note that Neon connection exhaustion typically manifests as Prisma `P2024` / `500` (because `error.middleware.ts` defaults unknown errors to `500`), NOT HTTP `429`, unless Neon's HTTP/control plane was hit—unlikely via Prisma TCP.
5. **Google Drive 429 Misattribution:** If users saw `429` in browser DevTools when loading Google Drive links or hotlinked `uc?export=view` images, that originates from `drive.google.com`, not `/api/resources`.

---

## 7. Frontend Performance Audit

### 7.1 Rendering Strategy & Static/Dynamic Breakdown
- **11 of 12 pages are `'use client'` static shells** (`/` included!). While Vercel serves the initial shell HTML quickly from the Edge CDN, the user receives **zero domain data** in the initial HTML on `/` and `/subjects`—forcing client-side hydration followed by sequential/parallel API calls to Render before meaningful content renders (hurting LCP/FCP and shifting 100% of data-fetching load onto the backend on every page view).
- **1 page (`/subjects/[id]`) is uncached dynamic SSR**, executing a Vercel Serverless Function on every visit.

### 7.2 Repeated API Requests, Waterfalls & Broken Client Patterns

| Issue | Location | Exact Behavior & Impact |
|---|---|---|
| **Global Auth Polling on Every Navigation** | `frontend/components/NavbarClient.tsx:L38-L40` | `useEffect(() => { checkSession(); }, [pathname])` fires `GET /api/auth/me` on **every page load and route change** for every user (authenticated or anonymous). Anonymous users generate constant 401s on Render; logged-in users generate constant DB lookups on Neon. |
| **Duplicate `GET /api/auth/me` in Admin** | `frontend/app/admin/layout.tsx:L19-L41`, `admin/login/page.tsx:L16-L24`, `admin/admins/page.tsx:L42` | Navigating inside `/admin/*` triggers **2 simultaneous `/api/auth/me` requests** (`NavbarClient` + `AdminLayout`), and **3 simultaneous `/api/auth/me` requests** on `/admin/admins`! |
| **Homepage Waterfall + DB Health Ping** | `frontend/app/page.tsx:L20-L51` | Every visitor to `/` sequentially executes `await api.getHealth()` (running `SELECT 1` on Neon!), waits for it to finish, and only *then* calls `await api.getSubjects()`. This doubles homepage data latency and blasts `/api/health` with end-user traffic. |
| **Hardcoded `cache: 'no-store'`** | `frontend/lib/api.ts:L27, L63` | Prevents browser HTTP caching and Next.js fetch caching across the entire app. |
| **Broken Retry Button** | `frontend/app/subjects/page.tsx:L169` | `onClick={() => setSemesterFilter(semesterFilter)}` passes the identical state value, which React bails out of—clicking **"Retry Connection" does nothing**. |
| **Missing `AbortController` on Search/Filter** | `frontend/app/subjects/page.tsx:L41-L65` | Rapid semester switching or typing after 300ms debounce can resolve out-of-order, displaying stale subjects. |
| **Full-Page Hard Reload on Auth** | `frontend/app/login/page.tsx:L31`, `register/page.tsx:L188`, `NavbarClient.tsx:L69` | Uses `window.location.href = '/'`, forcing a full document reload + JS re-parse + 3 fresh homepage API calls instead of client-side state update. |

### 7.3 Dependencies, Bundle Size, Images & Browser-Side Overhead
- **Dependency Footprint (Verified Lean):** `frontend/package.json` has **only 3 runtime dependencies** (`next`, `react`, `react-dom`). No heavy charting, icon, animation, or state libraries are installed (SVGs are inline).
- **Measured Local Build Chunks (`frontend/.next/static/chunks/`):**
  - 21 chunk files totaling **847.1 KB uncompressed** (~756.5 KB JS + 90.6 KB CSS; largest chunks: `223.7 KB`, `154.8 KB`, `110.0 KB` — primarily Next.js + React 19 runtime). Note: Gzip/Brotli wire transfer size is significantly smaller (~220–260 KB estimated, verify in browser DevTools Network tab).
  - Zero `next/dynamic` lazy loading (e.g., `CursorTrail` and admin modals are statically bundled).
- **Image Optimization & Google Drive Hotlinking:**
  - `next/image` is not used anywhere.
  - `frontend/app/profile/page.tsx:L368` loads profile avatars via `<img src="https://drive.google.com/uc?export=view&id=..." />`. Google Drive is not a CDN, does not resize/compress student uploads (a student can link a 10 MB DSLR JPEG), and actively throttles/blocks third-party `uc?export=view` embeds.
- **Pagination & Infinite Scrolling:** Completely absent on `/subjects`, `/subjects/[id]`, `/admin/resources`, `/admin/subjects`, `/admin/juniors`, and `/admin/admins`.

### 7.4 Browser-Side Workload vs. Backend Server Workload (1,000–3,000 Concurrent Visitors)

| Workload Type | Specific Source in Codebase | Scales with Concurrent Users? | Impact at 1,000–3,000 Visitors |
|---|---|---|---|
| **Browser-Side (Client CPU/GPU/RAM)** | `CursorTrail.tsx:L163-L294` — runs a continuous 60fps `requestAnimationFrame` loop forever (never pauses when idle; `isMoving` variable is set but never read!) + calls `window.getComputedStyle(target)` on every `mousemove` (forced style recalc). | **No** (isolated per user's laptop/device; disabled on touch devices). | Drains student laptop batteries and degrades UI responsiveness on low-end PCs, but exerts **zero** load on Vercel, Render, or Neon. |
| **Browser-Side (Client DOM/Memory)** | Unpaginated rendering of all resources/subjects/juniors in DOM tables & card grids. | **No** (per browser). | Negligible at <100 rows; degrades client rendering at 1,000+ rows. |
| **Backend Server Workload (Vercel + Render + Neon)** | `NavbarClient` calling `/api/auth/me` on every navigation; `/` calling `/api/health` + `/api/subjects`; `/subjects/[id]` running uncached SSR; `cache: 'no-store'` bypassing all caches; zero pagination; single Render Node.js instance + Neon DB queries. | **YES — linear/super-linear shared contention.** | **Primary crash vector.** 1,000–3,000 concurrent users arriving during exam prep or onboarding generate thousands of simultaneous uncached requests to a single Render instance and Neon DB. |

---

## 8. Security and Reliability Audit

### 8.1 Security Findings

#### [SEC-01] `GET /api/admins` Leaks All Users (Including All Juniors)
- **Issue Description:** `getAdmins()` queries `prisma.user.findMany()` without `where: { role: 'ADMIN' }`, returning every user in the database (admins + all registered juniors) to the admin operator management table—where an admin could inadvertently revoke a junior via `deleteAdmin` (which also fails to verify `targetUser.role === 'ADMIN'`).
- **Evidence:** `backend/src/controllers/admin.controller.ts:L13-L25, L123-L149`.
- **Severity:** **High** (Data Integrity / Logic Defect + Unbounded Payload)
- **Potential Impact:** Exposes all junior records on the admins page, bloats payload size linearly with student signups, and allows `DELETE /api/admins/:id` to delete non-admin accounts.
- **Recommended Resolution:** Add `where: { role: 'ADMIN' }` to `getAdmins()` and verify `targetUser.role === 'ADMIN'` inside a transaction in `deleteAdmin()`.
- **Verification:** Verifiable through code.

#### [SEC-02] Stored XSS / Dangerous URI Scheme Sink (`javascript:`) in `github` and `linkedin` URLs
- **Issue Description:** Both `register` and `updateProfile` validate `github` and `linkedin` using only `new URL(urlStr)` with **no protocol allowlist** (`http:` / `https:`). `javascript:alert(1)` is a syntactically valid URL in Node.js and browsers. These values are rendered directly into `<a href={...}>` on `/profile` and in the Admin Junior Inspector (`/admin/juniors`).
- **Evidence:** `backend/src/controllers/auth.controller.ts:L233-L249`; `backend/src/controllers/profile.controller.ts:L174-L190`; `frontend/app/profile/page.tsx:L474, L487`; `frontend/app/admin/juniors/page.tsx:L140-L147, L411-L412`.
- **Severity:** **High**
- **Potential Impact:** While `target="_blank"` mitigates direct `javascript:` execution in modern Chrome/Firefox left-clicks, non-standard clicks/browser edge cases or future removal of `target="_blank"` enable Stored XSS in the Admin's authenticated origin (even with `httpOnly` cookies, an XSS payload can call `POST /api/admins` to create an attacker-controlled Admin account). Similarly, `isValidGoogleDriveUrl` (`backend/src/utils/validation.helper.ts:L10-L20`) does not enforce `parsed.protocol === 'https:'`.
- **Recommended Resolution:** Enforce `parsed.protocol === 'https:' || parsed.protocol === 'http:'` (and preferably `https:` + host allowlists for `github.com`, `linkedin.com`, `drive.google.com`, `docs.google.com`) on both backend and frontend.
- **Verification:** Verifiable through code.

#### [SEC-03] Malformed Dummy Bcrypt Hash Defeats Login Timing-Attack Protection
- **Issue Description:** When a login email does not exist, `auth.controller.ts` runs `bcrypt.compare(password, '$2a$10$abcdefghijklmnopqrstuvwx')`. Because a valid bcrypt hash is **60 characters** (not 31), `bcryptjs.compare` fails length/format parsing and returns `false` almost instantaneously (<1ms) instead of running 2^10 Blowfish rounds (~80ms).
- **Evidence:** `backend/src/controllers/auth.controller.ts:L33-L38`.
- **Severity:** **Medium**
- **Potential Impact:** Allows remote attackers to enumerate valid student/admin `gsuiteEmail` accounts via response-time differences (~2ms vs ~80–150ms).
- **Recommended Resolution:** Replace `dummyHash` with a valid 60-character bcrypt hash generated with cost 10.
- **Verification:** Verifiable through code.

#### [SEC-04] Production Error Message Leakage in Global Error Handler
- **Issue Description:** For any error not matching Prisma codes `P2002`, `P2025`, or `P2003`, `errorHandler` sends `err.message` directly in the HTTP JSON response **even when `NODE_ENV === 'production'`**.
- **Evidence:** `backend/src/middleware/error.middleware.ts:L18-L19, L54-L58`.
- **Severity:** **High**
- **Potential Impact:** Database errors (Prisma connection failures, pool timeouts `P2024`, PostgreSQL constraint/schema errors, invalid JSON parser errors) leak internal infrastructure details, table/column names, or hostnames to end users.
- **Recommended Resolution:** For `statusCode >= 500` (or non-`AppError` exceptions) in production, always return a generic `'Internal Server Error'` message to clients while logging structured error details server-side.
- **Verification:** Verifiable through code.

#### [SEC-05] `sameSite: 'none'` Cookie Policy + Zero CSRF Protection
- **Issue Description:** Auth cookies are issued with `sameSite: 'none'; secure: true` in production (`auth.controller.ts:L66, L317`), despite the frontend proxying `/api/*` on the same origin via Vercel rewrites. No CSRF tokens or `Origin`/`Sec-Fetch-Site` enforcement exists on state-changing routes (`POST`/`PUT`/`DELETE`), and CORS explicitly allows requests with no `Origin` header (`!origin`) and any `http://localhost:*` origin **even in production** (`app.ts:L32-L38`).
- **Evidence:** `backend/src/controllers/auth.controller.ts:L63-L68, L91-L95, L314-L319`; `backend/src/app.ts:L28-L48`.
- **Severity:** **High**
- **Potential Impact:** Any malicious website visited by a logged-in student or admin can trigger authenticated cross-site state changes (or exploit permissive `http://localhost:*` CORS in production). `sameSite: 'none'` is only needed for cross-site cookies, which is unnecessary when using the `/api` proxy.
- **Recommended Resolution:** Switch cookies to `sameSite: 'lax'` (or `'strict'`), remove `origin.startsWith('http://localhost:')` when `NODE_ENV === 'production'`, and add CSRF protection (or `Origin` header verification on mutating requests).
- **Verification:** Verifiable through code.

#### [SEC-06] Broken Rate Limiting Under Double-Proxy Architecture + Unprotected Endpoints
- **Issue Description:**
  1. `app.set('trust proxy', 1)` (`backend/src/app.ts:L20`) trusts only 1 hop (Render's reverse proxy), whereas production requests traverse **2 proxies** (`Browser → Vercel Rewrite → Render Proxy → Express`). Consequently, `req.ip` can resolve to Vercel's egress IP rather than the student's IP, causing **all students to share one `loginLimiter` (10 req/15m) and `registerLimiter` (5 req/15m) bucket**.
  2. Rate limiting uses `express-rate-limit`'s default **in-memory store** (lost on restart, not shared across horizontal instances).
  3. Zero rate limiting exists on `POST /api/auth/change-password` (CPU-expensive bcrypt!), `GET /api/resources`, `GET /api/subjects`, `GET /api/health`, or `PUT /api/profile`.
- **Evidence:** `backend/src/app.ts:L20`; `backend/src/routes/auth.routes.ts:L9-L36`; `frontend/next.config.ts:L6-L10`.
- **Severity:** **Critical**
- **Potential Impact:** During an IT'30 onboarding session or exam morning, as few as **6 students registering or 11 students logging in within 15 minutes** can lock out the entire college with HTTP 429! Meanwhile, public read endpoints and `/api/auth/change-password` have zero abuse protection against scraping or bcrypt CPU DoS.
- **Recommended Resolution:** Verify actual `X-Forwarded-For` header chain in Render logs; move rate limiting to Redis-backed store (`rate-limit-redis`) with proper IP extraction (or eliminate Vercel API proxy hop); add tiered rate limits across all public/auth endpoints including `/api/auth/change-password`.
- **Verification:** Misconfiguration verifiable through code; exact `X-Forwarded-For` hop count requires runtime log inspection on Render.

#### [SEC-07] Additional Security Observations
- **SQL Injection Risk:** **Low.** All queries use Prisma ORM parameterized bindings; `health.routes.ts:L11` uses tagged template `prisma.$queryRaw\`SELECT 1\`` with zero user input interpolation.
- **Missing Input Length Caps & Registration Domain Enforcement:** No max-length constraints on string fields (`bio`, `hobbies`, `title`, `description`, `fullName`, etc.) beyond Express's default 100 KB JSON body limit. `POST /api/auth/register` accepts any valid email syntax (does not enforce `@iiests.ac.in` or `@students.iiests.ac.in`), allowing arbitrary internet signups.
- **Client-Side Admin Guard Missing Role Check:** `frontend/app/admin/layout.tsx:L29` checks `if (res.success && res.data)` without verifying `res.data.role === 'ADMIN'`, rendering the admin sidebar shell to logged-in `JUNIOR` users (backend `requireAdmin` still blocks API calls with 403).
- **No Token Revocation / Session Invalidation:** Stateless 24h JWTs cannot be invalidated on `logout` or `changePassword` (compromised token stays valid for up to 24h until expiry; deleting a user works only because `requireAuth` queries the DB on every request).
- **Unused Environment Variable (`ADMIN_SETUP_KEY`):** Present in `backend/.env.example` and local `backend/.env`, but referenced nowhere in `backend/src/`. Clean up dead secrets.
- **File Upload Validation:** N/A (no binary file upload endpoints exist).
- **Missing CUID Validation on Admin Routes:** `admin.routes.ts` does not register `router.param('id', ...)` CUID validation (unlike `subject.routes.ts` and `resource.routes.ts`).

### 8.2 Reliability, Resilience & Single Points of Failure (SPOFs)

| Failure Mode / SPOF | Evidence | Cascading Failure Chain |
|---|---|---|
| **Single Render Backend Instance** | `backend/src/server.ts` + hardcoded single Render URL in `frontend/next.config.ts` | Render Free-tier spin-down (or OOM/CPU freeze from bcrypt/traffic spike) → Vercel `/api/*` rewrites and `/subjects/[id]` SSR hang until timeout → entire portal becomes unusable (both homepage counts, subject directory, and subject details fail). |
| **Zero Timeouts or Retries** | `frontend/lib/api.ts:L26` (no `AbortSignal.timeout`), `backend/src/server.ts` (no HTTP timeouts), `backend/src/config/db.ts` (no statement timeout) | Slow Neon query or Render cold start causes hung connections to pile up in Node.js and Vercel Functions, exhausting concurrency limits across both platforms simultaneously. |
| **No Graceful Degradation on Neon Outage** | No caching layer (Redis/CDN) anywhere | Any brief Neon compute restart, suspend wake-up, or connection pool exhaustion immediately returns 500/503 across every single public read page. |
| **Unverified Database Backups / PITR** | Not configurable in code | Neon backup retention / Point-in-Time Restore (PITR) depends entirely on Neon plan (Free tier typically has minimal history window); combined with broken migration history (`[DB-02]`), disaster recovery readiness is currently **unverified and high-risk**. |
| **Google Drive External Dependency** | All `fileUrl` and `photoDriveLink` values | If Google Drive changes link formats, throttles a popular exam PDF/avatar, or an uploader revokes sharing permissions, resources silently break with no portal monitoring or fallback. |

---

## 9. Potential Bottlenecks & Priority Matrix

Ranked by **severity of impact on reaching the 1,000–3,000 simultaneous-user target**:

| Rank | ID | Bottleneck | Layer | Severity | Primary Impact at 1,000–3,000 Users | Code vs. Runtime Verification |
|---|---|---|---|---|---|---|
| **1** | **B-01** | **Zero Caching (CDN / ISR / Redis) + `cache: 'no-store'` Everywhere** | Frontend + Vercel + Backend | **Critical** | 100% of read-heavy curriculum traffic (`/` subjects, `/subjects`, `/subjects/[id]`) hits Render + Neon on every view instead of serving 95%+ from CDN/Redis. | Verified in code |
| **2** | **B-02** | **Single Render Web Service + Vercel Rewrite Double-Proxy Hop** | Render + Vercel | **Critical** | Single Node.js instance becomes CPU/event-loop/memory bottleneck; Free-tier cold starts (30–60s) cause 504s; Vercel Hobby rewrite/origin transfer caps exhausted rapidly. | Proxy verified in code; Render tier/CPU requires dashboard |
| **3** | **B-03** | **Neon `-pooler` Missing `pgbouncer=true` & Untuned `connection_limit`** | Neon + Prisma | **Critical** | Prepared-statement crashes and `P2024` connection pool exhaustion under concurrent DB queries. | Local `.env` verified; Render prod env & Neon metrics require dashboard |
| **4** | **B-04** | **`NavbarClient` Calling `GET /api/auth/me` (DB Query) on Every Route Change + Homepage `/api/health` (`SELECT 1`)** | Frontend + Backend + DB | **Critical** | Multiplies API/DB load 2×–3× per user session; every homepage hit forces `SELECT 1` + `subjects._count` + `user.findUnique`. | Verified in code |
| **5** | **B-05** | **`trust proxy = 1` + In-Memory `express-rate-limit` Behind Vercel → Render** | Backend + Proxies | **Critical** | All users potentially collapse into 1 shared IP bucket → mass HTTP 429 lockouts during login/register spikes (e.g., batch onboarding). | Code verified; `X-Forwarded-For` chain requires Render logs |
| **6** | **B-06** | **Pure-JS `bcryptjs` Blocking Single Node.js Event Loop** | Backend (Render) | **High** | Concurrent logins/registrations (e.g., 50+ req/s) freeze the single Node.js thread, spiking latency on all read endpoints simultaneously. | Verified in code; CPU saturation requires k6 + Render metrics |
| **7** | **B-07** | **Uncached Dynamic SSR on `/subjects/[id]`** | Vercel + Backend | **High** | Every subject click invokes a Vercel Serverless Function + synchronous Render HTTP call + Neon query; burns Vercel Hobby invocation limits. | Verified in code + `.next` manifest |
| **8** | **B-08** | **Unbounded List Endpoints & Uncompressed JSON Responses** | Backend + DB | **High** | No pagination (`GET /api/resources`, `/subjects`, `/admins`, `/admin/juniors`) + no gzip/brotli compression increases memory, latency, and egress. | Verified in code; payload sizes require DB row counts |
| **9** | **B-09** | **Missing DB Indexes & Unindexed `ILIKE` Search** | Neon PostgreSQL | **Medium→High** | Sequential scans on `ILIKE '%...%'` search and unindexed sorts degrade DB CPU as catalog and student count grow. | Schema verified; query cost requires `EXPLAIN ANALYZE` |
| **10** | **B-10** | **Security & Correctness Defects (`GET /api/admins` leak, `javascript:` URL sink, raw error leakage, `sameSite: 'none'`, broken migration chain)** | Backend + Frontend | **High** | Privilege/data exposure, admin XSS risk, CSRF surface, and inability to cleanly recover DB via migrations. | Verified in code |
| **11** | **B-11** | **Google Drive Hotlinked Images (`uc?export=view`) & `CursorTrail` Idle 60fps Canvas** | Frontend / External | **Low–Medium** | Broken/throttled profile photos on `/profile` and client-side laptop battery/CPU drain (does not impact backend scalability). | Verified in code |

---

## 10. Scaling Readiness Assessment

### 10.1 Key Load-Testing Terminology (Critical Distinctions)
Before evaluating capacity targets, four frequently conflated metrics must be separated:

- **Concurrent Visitors (Simultaneous Users):** Total number of people with the portal open in their browser during a given window (e.g., 3,000 students studying before an exam). Most are reading PDFs on Google Drive or scanning a page ("think time" of 15–120 seconds between clicks).
- **Virtual Users (VUs):** Simulated browser/client threads in a load testing tool (e.g., Grafana k6). A VU executing a realistic user journey *with* think time models a concurrent visitor; a VU in a tight loop with zero think time generates far higher server load than a real human.
- **Requests Per Second (RPS):** Total HTTP requests arriving at the infrastructure per second. Roughly: $\text{RPS} = \frac{\text{Active Users} \times \text{Requests per Page View}}{\text{Average Think Time (s)}}$.
  - *Concrete math for THIS portal today:* A student landing on `/` triggers **3 API calls** (`/auth/me`, `/health`, `/subjects`). Navigating to `/subjects` triggers **2 more** (`/auth/me`, `/subjects`). Clicking `/subjects/[id]` triggers **1 SSR function + 1 backend call + 1 `/auth/me`** = 2 backend calls.
  - Under a realistic 30-second average think time with 2.5 API calls per interaction:
    - **1,000 concurrent visitors** ≈ **~83 API RPS** (plus bursts of 200–400 RPS if synchronized, e.g., link shared in a WhatsApp group!).
    - **3,000 concurrent visitors** ≈ **~250 sustained API RPS** (and **600–1,200+ peak RPS** during synchronized bursts!).
    - **5,000 concurrent visitors** ≈ **~417 sustained API RPS** (and **1,000–2,000+ peak RPS**).
- **Concurrent Requests (In-Flight Requests):** The number of requests actively being processed *at the exact same millisecond* (Little's Law: $L = \lambda \times W$, i.e., $\text{In-Flight} = \text{RPS} \times \text{Avg Response Latency (s)}$). If Render latency degrades from `0.1s` to `2.0s` under CPU saturation, **250 RPS balloons from 25 in-flight requests to 500 in-flight requests**, rapidly exhausting Prisma's connection pool and causing a cascading meltdown.

### 10.2 Readiness Matrix Across Target Workloads

> **Engineering Disclaimer:** Source-code inspection **cannot** prove an application can sustain a specific RPS or user count. Capacity depends on verified Render instance specs (vCPU/RAM), Neon Compute Units (CU) and connection limits, Vercel plan ceilings, dataset size, and real think-time distributions. The table below states static architectural risks and what empirical verification is required.

| Target Simultaneous Users | Estimated Sustained / Burst API RPS (Current Uncached App) | Static Architectural Readiness Assessment | Primary Failure Risks if Unchanged | Required Empirical Verification |
|---|---|---|---|---|
| **100 users** (Initial baseline) | ~8–10 RPS (burst ~30–50 RPS) | **Conditionally viable ONLY if Render is on an always-on paid tier and `pgbouncer=true` is fixed.** | Render Free-tier cold start 504s; `loginLimiter`/`registerLimiter` proxy IP collisions locking out students; broken `BACKEND_URL` on SSR. | Verify Render/Neon/Vercel dashboards + baseline k6 smoke test (staging). |
| **500 users** (Moderate traffic) | ~40–50 RPS (burst ~100–200 RPS) | **At-risk / Likely degradation during bursts.** | Single Render Starter instance CPU contention (especially if logins occur concurrently with `bcryptjs`); Neon connection spikes; 1,500+ API calls/min on `/health` & `/auth/me`. | Staging k6 ramp test (50–200 RPS) + Render CPU/event-loop lag + Neon active connections. |
| **1,000 users** (High traffic) | ~80–100 RPS (burst ~250–400 RPS) | **Not ready in current baseline.** | Zero CDN/Redis caching funnels all traffic to 1 Express process + Neon; Prisma `P2024` pool timeouts; Vercel Hobby Edge/Function quota exhaustion; mass 429s on auth. | Full staging k6 load test + Neon CU/IOPS telemetry + Vercel/Render resource limits. |
| **2,000 users** (Stress workload) | ~165–200 RPS (burst ~500–800 RPS) | **Not ready — high probability of service outage.** | Cascading latency spike (Little's Law queue explosion) on Render Express; DB CPU saturation on `_count` & `ILIKE` queries; Vercel rewrite timeouts (`504`). | Post-optimization k6 stress test with Redis + CDN caching + pooled DB tuning. |
| **3,000 users** (Primary target) | ~250 RPS (burst ~750–1,200+ RPS) | **Not ready — requires caching, architecture refactor, and paid tiers.** | Complete collapse without offloading 90–98% of reads (`GET /subjects`, `/subjects/:id`, `/resources`) to CDN/ISR/Redis and eliminating per-navigation `/auth/me` & `/health` DB hits. | k6 load + spike tests (3,000 VUs with realistic think times + synchronized exam-rush spike profile). |
| **5,000 users** (Future target) | ~400+ RPS (burst ~1,200–2,000+ RPS) | **Not ready — requires horizontal backend scaling + full caching + dedicated DB capacity.** | Single-instance Express SPOF, single-region routing, Vercel/Render bandwidth & compute ceilings, and Neon CU autoscaling limits. | Multi-instance k6 soak & breakpoint testing + real production traffic profiling (RUM/APM). |

---

## 11. Infrastructure Cost and Limits Assessment

> **No Invented Quotas or Pricing:** Account-specific quotas, free-tier allowances, and current pricing vary by billing cycle and provider updates. Below are all verified external services, their exact integration, known structural cost drivers, and what you must check manually.

| Service | Verified Integration | Plan (Verifiable?) | Key Usage Limit Dimensions to Check | Potential Scaling & Hidden Costs | Information Requiring Manual Collection |
|---|---|---|---|---|---|
| **Vercel** | Hosts Next.js 16 frontend (`frontend/`), serves static chunks, executes `/subjects/[id]` SSR functions, and proxies `/api/*` via `next.config.ts` rewrites. | **Hobby** (stated by user; not verifiable in code) | Monthly Edge Requests, Fast Origin Transfer (GB), Serverless Function Invocations & Active CPU/GB-hrs, Function/Rewrite max timeout, Commercial-use restriction. | **Hidden cost #1:** Proxying `/api/*` through Vercel counts toward Edge Requests & Fast Origin Transfer twice (origin→Vercel→client). **Hidden cost #2:** Uncached SSR on `/subjects/[id]` burns function invocations/CPU on every click. Pro plan seats/overages apply once Hobby limits are exceeded. | Current monthly usage across all metrics; active plan terms; whether `BACKEND_URL` is configured; deployed region. |
| **Render** | Hosts persistent Express.js backend (`https://iiests-it-resource-portal.onrender.com`). | **Unverified** (not in repo; no `render.yaml`) | Instance type (vCPU / RAM), Free-tier idle spin-down (15 min) & monthly free hours, outbound bandwidth (GB), horizontal instance scaling & zero-downtime deploy support, HTTP request concurrency/timeout. | **Hidden cost:** Running uncached reads & uncompressed JSON through Render inflates CPU usage and outbound bandwidth, forcing premature upgrades to higher-tier instances or multiple replicas. Free tier cannot be used for production (spin-down causes 30–60s cold starts). | Current instance tier (Free / Starter / Standard), vCPU/RAM, region, bandwidth usage, auto-deploy branch, and production env vars. |
| **Neon PostgreSQL** | Primary relational database (`Subject`, `Resource`, `User`, `JuniorProfile`) via Prisma. | **Unverified** (not in repo) | Compute Units (CU) min/max autoscaling, monthly Compute Hours, storage (GB), concurrent connection limits (direct & pooled PgBouncer), data transfer/egress, Point-in-Time Restore (PITR) history window. | **Hidden cost #1:** Homepage calling `GET /api/health` (`SELECT 1`) + `NavbarClient` calling `/api/auth/me` prevents Neon from ever suspending to zero during low traffic, burning Compute Hours 24/7. **Hidden cost #2:** Uncached reads + `ILIKE` scans push CU autoscaling higher under bursts. | Current Neon plan, CU min/max, compute hours consumed this cycle, active region, storage used, PITR retention window, and PgBouncer max connections. |
| **Google Drive / Docs** | External links for PDF resources (`Resource.fileUrl`) and hotlinked profile images (`JuniorProfile.photoDriveLink` → `uc?export=view`). | Personal/Institutional Google account (**Unverified**) | Google Drive per-file download/view quota limits and hotlink throttling (HTTP 403/429 on high-traffic files). | Zero direct dollar cost, but **high reliability risk**: a single popular exam PDF or hotlinked avatar can hit Google Drive's undocumented viral view quota during exam week with zero SLA. | Confirm sharing permissions and whether institutional Google Workspace or personal Drive accounts host the PDFs. |
| **Google Fonts** | `Geist` and `Geist_Mono` imported via `next/font/google` in `frontend/app/layout.tsx`. | Free (self-hosted by Next.js at build time) | None at runtime (served from Vercel CDN). | Minimal static asset bandwidth on Vercel. | None required. |
| **GitHub** | Source repository (`Raj-Mandhyan/iiests-it-resource-portal.git`), likely triggers Vercel & Render auto-deploys. | Unverified (Free/Pro) | GitHub Actions minutes (none currently configured; no `.github/workflows/`). | None currently. | Confirm branch protection & deploy webhooks. |

---

## 12. Missing Information Requiring Dashboard Verification (Manual Verification Checklist)

Because external provider dashboards are not accessible from this workspace, manually collect the following metrics and configurations before starting Phase 1:

### A. Vercel Dashboard Checklist
- [ ] **Project Settings → General:** Confirm Root Directory (`frontend`), Framework Preset (`Next.js`), and Node.js Version.
- [ ] **Project Settings → Environment Variables:** Verify whether `BACKEND_URL` and `NEXT_PUBLIC_API_URL` are defined for Production, Preview, and Development (confirm `BACKEND_URL` points to Render so `/subjects/[id]` SSR works).
- [ ] **Project Settings → Functions:** Record default **Function Region** (e.g., `iad1`, `bom1`, `sin1`), **Function Max Duration**, and whether **Fluid Compute** is enabled.
- [ ] **Usage / Billing Dashboard:** Record current billing-cycle consumption vs. Hobby limits for:
  - Edge Requests
  - Fast Data Transfer & Fast Origin Transfer (GB)
  - Function Invocations & Function Duration / Active CPU
- [ ] **Logs & Firewall (Observability → Logs / Firewall):** Filter historical logs for HTTP `429`, `502`, `504`, and `/api/resources` to check whether Vercel Edge/Firewall or Render upstream originated prior 429s.
- [ ] **Speed Insights / Web Analytics (if enabled):** Record real p75 LCP, TTFB, and daily/peak visitor counts.

### B. Neon Console Checklist
- [ ] **Project Overview / Settings → Compute:** Record current **Plan** (Free / Launch / Scale), **Region** (compare against Vercel & Render regions!), **Compute Size (Min CU – Max CU)**, and **Auto-suspend timeout**.
- [ ] **Connection Details:** Confirm whether Render's `DATABASE_URL` uses the `-pooler` endpoint and whether `?pgbouncer=true`, `connection_limit`, and `pool_timeout` are present.
- [ ] **Monitoring Dashboard:** Collect 7-day / 30-day baselines for:
  - CPU & RAM utilization (%)
  - Active & Idle Connections vs. max connection limit
  - Database Size (MB/GB) and Working Set vs. Shared Buffers cache hit rate
  - Deadlocks / Connection errors / Compute cold-start frequency
- [ ] **SQL Editor (Read-Only Diagnostics — run manually during low traffic):**
  - Check exact row counts (`Subject`, `Resource`, `User`, `JuniorProfile`).
  - Check `pg_stat_statements` (if enabled) for top queries by `total_exec_time` and `calls`.
- [ ] **Restore / Branching Settings:** Confirm current **Point-in-Time Restore (PITR)** retention window (hours/days) and backup policy.

### C. Render Dashboard Checklist (Confirmed Active Backend Host)
- [ ] **Service Overview (`iiests-it-resource-portal`):** Record **Instance Type / Plan** (Free / Starter / Standard — exact vCPU & RAM), **Region**, **Node.js Version**, and **Instance Count**.
- [ ] **Settings → Build & Deploy:** Record exact **Root Directory** (`backend`), **Build Command**, **Start Command**, and **Health Check Path** (confirm whether Render calls `/api/health` periodically!).
- [ ] **Environment Variables:** Verify presence (do not copy secret values) of `NODE_ENV=production`, `DATABASE_URL` (check for `pgbouncer=true` and `connection_limit`!), `DIRECT_URL`, `FRONTEND_URL`, `SESSION_SECRET` (entropy/length), and remove unused `ADMIN_SETUP_KEY` if confirmed dead.
- [ ] **Metrics Tab:** Record baseline and peak **CPU Utilization**, **Memory Utilization**, **HTTP Requests/sec**, **Response Latency (p50/p95/p99)**, and **HTTP Status Code breakdown (2xx/4xx/429/5xx)**.
- [ ] **Logs Tab:** Inspect incoming request headers (specifically `X-Forwarded-For` hop count from Vercel rewrites) to confirm whether `trust proxy` should be `2` (or eliminated by direct API subdomain), and search historical logs for `429`, `P2024`, `prepared statement`, and `504` errors.

---

## 13. Recommended Improvements (Summary — Not Yet Implemented)

1. **Eliminate Unnecessary Traffic Multipliers First (Highest ROI):**
   - Stop calling `GET /api/health` from the public homepage (`app/page.tsx`). Keep `/api/health` strictly for uptime monitors / Render health checks.
   - Replace `NavbarClient`'s `useEffect(..., [pathname])` `/api/auth/me` polling with a shared React Auth Context hydrated once on app mount (and updated on login/logout), and remove duplicate `/api/auth/me` calls in `AdminLayout` and `admin/admins`.
   - Convert `/` and `/subjects/[id]` to **Next.js ISR** (e.g., `revalidate = 300` + on-demand revalidation on admin writes) so static/revalidated HTML is served directly from Vercel's Edge CDN.
2. **Fix Critical Database & Prisma Foundations:**
   - Ensure `DATABASE_URL` includes `?sslmode=require&pgbouncer=true&connection_limit=<tuned>&pool_timeout=20`.
   - Repair the broken Prisma migration chain so fresh environments/DR databases can run `prisma migrate deploy` cleanly, and fix `seed.ts` (use `gsuiteEmail` + `createMany`).
   - Add missing B-tree composite indexes (`Resource(subjectId, createdAt DESC)`, `Resource(type, createdAt DESC)`, `User(role, createdAt DESC)`) and `pg_trgm` indexes for search.
   - Add strict pagination (`take`/`skip` or cursor) across all list endpoints and parallelize sequential queries (`getResourceStats`, `getResourcesBySubjectId`).
   - Cache authenticated user claims or stop querying `prisma.user.findUnique` on every JWT check (use Redis session/revocation cache instead of hitting PostgreSQL on every request).
3. **Fix Proxy, Rate Limiting & Security Defects Immediately:**
   - Fix `GET /api/admins` (`where: { role: 'ADMIN' }`), `deleteAdmin` transaction + role check, and `AdminLayout` `role === 'ADMIN'` check.
   - Enforce `https:`/`http:` protocol allowlisting on `github`, `linkedin`, `fileUrl`, and `photoDriveLink` to close the `javascript:` URI sink.
   - Replace the malformed 31-char bcrypt dummy hash with a valid 60-char hash.
   - Sanitize `error.middleware.ts` so raw internal errors are never returned to clients in production.
   - Fix `sameSite: 'lax'` cookie policy, remove production `http://localhost:*` CORS bypass, add CSRF protection, and add rate limiting to `/api/auth/change-password` and public endpoints.
   - Resolve the `Vercel Rewrite → Render Proxy` hop: either use a dedicated API subdomain (`api.<domain>`) to remove Vercel rewrite quota/latency/double-proxy overhead, or accurately configure `trust proxy` after verifying `X-Forwarded-For` headers in Render logs.
4. **Add Multi-Layer Caching & Compression:**
   - Enable Express `compression` (gzip/brotli) and explicit HTTP `Cache-Control` / `stale-while-revalidate` headers on public read endpoints (`GET /api/subjects`, `/api/subjects/:id`, `/api/resources`).
   - Introduce **Redis** for (a) read-through caching of subjects, subject details, resources, and admin stats (with invalidation on admin mutations), (b) distributed `rate-limit-redis` stores, and (c) fast session/JWT revocation checks.
   - Replace Google Drive `uc?export=view` avatar hotlinking with proper object storage / CDN (e.g., Cloudflare R2 / S3 / Vercel Blob) and `next/image` optimization.
5. **Co-locate Regions & Upgrade Compute Tiers Before Scale:**
   - Verify and align **Vercel Function Region**, **Render Region**, and **Neon Region** in the same geographic region (e.g., Singapore `sin1` or Mumbai `bom1` for IIEST Shibpur India student traffic, or closest mutually supported region) to cut cross-continent RTT by 150–300ms per query!
   - Ensure Render runs on an **always-on** tier (no Free-tier spin-down) with horizontal scaling readiness once Redis replaces in-memory state.

---

## 14. Prioritised Action Plan (Subsequent Phases Roadmap)

> **Reminder:** None of the steps below have been executed during this baseline audit. Follow this exact sequence so every optimization is measured against empirical telemetry rather than guesswork.

### Phase 0: Pre-Work — Manual Dashboard Collection & Emergency Security Hotfixes (Week 1)
- Complete the **Manual Verification Checklist** (Section 12) across Vercel, Neon, and Render to record baseline quotas, tiers, regions, and `X-Forwarded-For` proxy headers.
- Patch critical correctness/security bugs that pose immediate risk even at low traffic:
  1. Verify/add `pgbouncer=true` & `connection_limit` on Render `DATABASE_URL`.
  2. Fix `GET /api/admins` filter, `deleteAdmin` transaction/role check, `AdminLayout` role check, `javascript:` URL protocol validation, raw production error leakage, malformed bcrypt dummy hash, `sameSite: 'lax'` + CORS production restriction, and `trust proxy` configuration.

### Phase 1: Observability Implementation (OpenTelemetry, Prometheus, Grafana, Loki, Tempo)
*Instrument BEFORE optimizing so you have measurable before/after baselines.*
1. Add **OpenTelemetry Node.js SDK** to the Express backend (`backend/src/`) with auto-instrumentation for Express, HTTP, and Prisma (`@prisma/instrumentation`).
2. Export **Prometheus-compatible metrics** (`/metrics` protected endpoint or OTLP push): request rate, error rate, p50/p95/p99 latency per route (RED metrics), Node.js event-loop lag, heap/RSS memory, and Prisma query duration / active connection pool wait metrics.
3. Replace raw `console.log`/`console.error` with structured JSON logging (e.g., `pino`) shipped to **Grafana Loki** with trace IDs (`trace_id`, `span_id`) correlated to **Grafana Tempo** distributed traces.
4. Build baseline **Grafana dashboards** tracking: Express RED + Event Loop Lag, Prisma/Neon Query Latency & Pool Utilization, Auth/Rate-Limit 429 counts, and Frontend Real User Monitoring (Web Vitals).

### Phase 2: Application & Database Code Optimisation
1. **Frontend request reduction:** Remove `/api/health` from `/`, implement a single React Auth Context (eliminating per-route `/api/auth/me` bursts and admin duplicates), fix the broken retry button in `/subjects`, add `AbortController` to filter fetches, and pause `CursorTrail` `requestAnimationFrame` when idle (removing `getComputedStyle` from `mousemove`).
2. **Database optimization:** Repair Prisma migration history (`[DB-02]`), add composite & `pg_trgm` indexes, add cursor/offset pagination to all list routes, parallelize `getResourceStats` and simplify redundant `findUnique` pre-checks, and fix `seed.ts` with batched `createMany`.
3. **Backend HTTP hardening:** Add `compression` middleware, configure explicit HTTP `server.requestTimeout` / `keepAliveTimeout` and frontend `AbortSignal.timeout`, and evaluate offloading password hashing to native `argon2`/`bcrypt` or worker threads if login bursts saturate the event loop.

### Phase 3: Redis Integration
1. Provision managed Redis (co-located in the same region as Render, e.g., Upstash / Render Key Value / Redis Cloud).
2. Implement **cache-aside** caching for public catalog endpoints (`GET /api/subjects`, `GET /api/subjects/:id`, `GET /api/resources`, `GET /api/resources/stats`) with deterministic key invalidation on Admin `POST`/`PUT`/`DELETE` mutations.
3. Migrate `express-rate-limit` from in-memory store to **`rate-limit-redis`** (prerequisite for multi-instance Render scaling) and apply tiered rate limits across auth (`login`, `register`, `change-password`) and public endpoints.
4. Implement Redis-backed user/session caching and JWT revocation list (eliminating `prisma.user.findUnique` on every authenticated request while enabling immediate logout/password-change revocation).

### Phase 4: CDN & Caching Optimisation
1. Convert `/` and `/subjects/[id]` to **Next.js ISR** with `revalidate` + on-demand revalidation webhooks triggered by Admin catalog mutations; remove global `cache: 'no-store'` from `frontend/lib/api.ts` for public read endpoints.
2. Add proper `Cache-Control: public, s-maxage=..., stale-while-revalidate=...` headers on cacheable public API responses.
3. Evaluate moving the backend behind a custom subdomain (`api.<domain>`) to bypass Vercel external rewrite proxy hops, cutting latency and eliminating Vercel Fast Origin Transfer double-billing.
4. Migrate student profile photos off Google Drive `uc?export=view` hotlinking onto an object storage + CDN bucket (e.g., Cloudflare R2) with `next/image` optimization.

### Phase 5: Background Job Processing (If Required)
*Current audit verdict: **Not required today**, because the portal has no email delivery, PDF processing, thumbnail generation, or heavy asynchronous workflows.*
- Introduce a lightweight queue (e.g., **BullMQ on Redis**) **only when** you add asynchronous workloads such as:
  - Verification/password-reset emails (SMTP/Resend)
  - Automated Google Drive link health-checker cron (detecting broken/private PDF links)
  - Image ingestion/resizing pipeline for profile photos
  - Audit log / analytics aggregation

### Phase 6: Reliability & Disaster Recovery
1. Verify and test clean database bootstrap from repaired Prisma migrations on an isolated Neon staging branch.
2. Upgrade/configure Neon **Point-in-Time Restore (PITR)** retention window and schedule automated logical `pg_dump` backups to external object storage; run a quarterly restore drill.
3. Configure external synthetic uptime monitoring (e.g., Grafana Cloud Synthetic Monitoring / Better Stack) targeting `/api/health` and key student pages, with alerting on 5xx spikes, latency >1s, and DB pool saturation.
4. Add graceful fallback UI states and circuit-breaking/stale-cache serving when Neon or Render experiences transient blips.

### Phase 7: Load Testing Using Grafana k6 (Against Staging — NEVER Production)
1. Provision an isolated **staging environment** mirroring production (staging Vercel preview + staging Render service + Neon branch + staging Redis) populated with realistic synthetic data (e.g., 50+ subjects, 500–2,000 resources, 1,000+ junior profiles).
2. Design realistic **k6 user journey scripts** with proper think times (e.g., 70% anonymous/student browsing `/ → /subjects → /subjects/[id]`, 20% search/filter, 5% login/profile view, 5% registration/admin writes).
3. Execute progressive test profiles while watching Grafana dashboards (RED, event-loop lag, Redis hit rate, Neon CU/connections):
   - **Smoke test:** 20 VUs (5 min) — verify zero 5xx/429 errors.
   - **Baseline load:** 500 → 1,000 VUs (15 min) — verify p95 < 300ms, error rate < 0.1%.
   - **Target load:** 3,000 VUs (20 min) — verify stability without pool exhaustion or OOM.
   - **Exam-rush spike test:** 100 → 3,000 VUs in 30 seconds — verify CDN/Redis absorb the shock without collapsing Render/Neon.
   - **Stress / Breakpoint test:** Ramp toward 5,000+ VUs to identify the exact next bottleneck.

### Phase 8: Infrastructure Scaling
Based strictly on **Phase 7 k6 empirical bottlenecks**:
1. Co-locate Vercel, Render, Redis, and Neon in the lowest-latency region for your student base.
2. Upgrade Render to paid always-on instances and enable **horizontal autoscaling (2+ instances)** once all state (rate limits, caches) lives in Redis.
3. Right-size Neon Compute Units (min/max CU) and Prisma `connection_limit` per Render replica (`replicas × connection_limit < Neon PgBouncer client limit`).
4. Upgrade Vercel plan (Hobby → Pro) once traffic/commercial usage or Edge Request / Origin Transfer / SSR Function limits require it.
