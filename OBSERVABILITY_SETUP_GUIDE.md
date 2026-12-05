# Phase 3 — Production Observability Setup Guide
## IT Student Resource Portal

This guide covers end-to-end external configuration for **Sentry** (error tracking & release correlation), **Better Stack** (external uptime monitoring & outage alerts), and the native dashboards of **Vercel**, **Render**, and **Neon PostgreSQL**.

> [!IMPORTANT]
> The application code is fully instrumented and verified locally, but **no live Sentry DSNs or Better Stack monitors are configured in this repository**. You must complete the dashboard steps below and add your environment variables in Vercel and Render before live production telemetry will flow.

---

## 1. Observability Architecture Overview

| Layer | Hosting | Primary Error & Performance Tool | Primary Availability & Infrastructure Tool |
|---|---|---|---|
| Frontend (`frontend/`) | Vercel (Next.js 16) | Sentry (`@sentry/nextjs` v11) | Better Stack Monitor 1 + Vercel Logs/Deployments |
| Backend (`backend/`) | Render (Express.js) | Sentry (`@sentry/node` v11) + Pino JSON stdout logs | Better Stack Monitors 2 & 3 + Render Events/Metrics/Logs |
| Database | Neon PostgreSQL | Sentry (`prismaIntegration` + `health-check-db`) | Better Stack Monitor 3 (`/api/health/ready`) + Neon Monitoring |
| Cache | Render Key Value (Redis/Valkey) | Sentry (`redisIntegration`, throttled) + Pino `redis.*` events | Render Key Value metrics + `/api/health/ready` (`dependencies.redis`) |

---

## 2. Sentry Setup

### 2.1 Create Sentry Account & Two Separate Projects
1. Sign in to [https://sentry.io](https://sentry.io) (Free Developer plan is sufficient for initial launch).
2. Create **two separate Sentry projects** inside your Sentry organization so frontend and backend alerts, releases, and quotas remain cleanly separated:
   - **Project 1 (Frontend):** Platform = **Next.js**, suggested slug = `it-portal-frontend`
   - **Project 2 (Backend):** Platform = **Node.js (Express)**, suggested slug = `it-portal-backend`
3. Copy each project's **DSN** from **Project Settings -> Client Keys (DSN)**:
   - Frontend DSN -> used as `NEXT_PUBLIC_SENTRY_DSN`
   - Backend DSN -> used as `SENTRY_DSN`

### 2.2 Create a Build-Time Auth Token (Frontend Source Maps)
So browser stack traces in Sentry show original TypeScript source lines instead of minified Next.js bundles:
1. Go to **Sentry -> Settings -> Auth Tokens** (or Organization Settings -> Developer Settings -> Internal Integration / User Auth Token).
2. Create a token scoped to:
   - `project:releases`
   - `org:read`
   - `project:write` (for uploading source maps)
3. Copy the token -> used **only** as `SENTRY_AUTH_TOKEN` in Vercel build environment variables.
4. Note your **Organization Slug** (`SENTRY_ORG`) and **Frontend Project Slug** (`SENTRY_PROJECT`, e.g. `it-portal-frontend`).

> [!CAUTION]
> **Never** prefix `SENTRY_AUTH_TOKEN` with `NEXT_PUBLIC_`, and **never** commit it to Git or `.env.example`. `frontend/next.config.ts` uses `withSentryConfig` from `@sentry/nextjs/config` to upload source maps during `next build` and immediately delete `.map` files from the public output (`deleteSourcemapsAfterUpload: true`).

---

## 3. Environment Variables Reference

### 3.1 Frontend — Vercel Environment Variables & Local `frontend/.env.local`

| Variable | Visibility | Where to Set | Recommended Value | Purpose |
|---|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | Public (browser + server) | Vercel (Production & Preview), optional local `.env.local` | `https://<key>@o<org>.ingest.sentry.io/<id>` | Enables `@sentry/nextjs` client/server/edge capture |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | Public | Vercel Production / Preview | `production` (Prod), `preview` (Preview), `development` (Local) | Separates environments in Sentry |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | Public | Vercel Production / Preview | `0.1` (Prod), `0.25` (Preview/Local) | Conservative performance trace sampling (10% in prod) |
| `SENTRY_AUTH_TOKEN` | **PRIVATE (Build-only)** | Vercel (Production & Preview) | `<sentry-auth-token>` | Uploads Next.js source maps at build time |
| `SENTRY_ORG` | Build-time | Vercel (Production & Preview) | `<your-sentry-org-slug>` | Sentry org slug for source map upload |
| `SENTRY_PROJECT` | Build-time | Vercel (Production & Preview) | `it-portal-frontend` | Sentry frontend project slug |

> [!NOTE]
> `NEXT_PUBLIC_SENTRY_RELEASE` is optional. On Vercel, `VERCEL_GIT_COMMIT_SHA` is automatically available during build and attached to source maps by `withSentryConfig`. If you want identical release strings in client events, you may also set `NEXT_PUBLIC_SENTRY_RELEASE` or rely on `withSentryConfig` release injection.

### 3.2 Backend — Render Environment Variables & Local `backend/.env`

| Variable | Visibility | Where to Set | Recommended Value | Purpose |
|---|---|---|---|---|
| `SENTRY_DSN` | **PRIVATE (Server-only)** | Render Web Service, optional local `.env` | `https://<key>@o<org>.ingest.sentry.io/<id>` | Enables `@sentry/node` instrumentation |
| `SENTRY_ENVIRONMENT` | Server | Render Web Service | `production` (or `staging`) | Tags all backend Sentry events & Pino logs |
| `SENTRY_RELEASE` | Server (Optional) | Render (auto-falls back to `RENDER_GIT_COMMIT`) | Leave blank on Render to auto-use `RENDER_GIT_COMMIT` | Correlates exceptions to exact deployed commit |
| `SENTRY_TRACES_SAMPLE_RATE` | Server | Render Web Service | `0.1` | Conservative 10% trace sampling (`/api/health/live` is always 0%) |
| `LOG_LEVEL` | Server | Render Web Service | `info` (Prod), `debug` (Local) | Controls Pino structured JSON stdout verbosity |
| `SLOW_REQUEST_THRESHOLD_MS` | Server | Render Web Service | `1500` | Logs `http.response.slow` warning above threshold |
| `DB_HEALTH_TIMEOUT_MS` | Server | Render Web Service | `3000` | Hard timeout for `SELECT 1` in `/api/health/ready` |
| `DB_HEALTH_CACHE_MS` | Server | Render Web Service | `15000` | Caches DB health result to prevent monitor storms hitting Neon |

---

## 4. Sentry Alert Rules (Noise-Free Recommended Setup)

In **each** Sentry project (`it-portal-frontend` and `it-portal-backend`), configure concise alert rules under **Alerts -> Create Alert Rule -> Issues**:
1. **New Issue Alert:** Trigger when *A new issue is created* in `environment == production` -> send Email (and optional Slack/Discord webhook).
2. **Error Spike Alert:** Trigger when *The issue is seen more than 10 times in 5 minutes* in `environment == production` -> send immediate notification.
3. **Expected 4xx Filtering:** Already enforced in code (`frontend/lib/api.ts` and `backend/src/middleware/error.middleware.ts`) so invalid passwords (`401`), missing records (`404`), validation failures (`400`), and rate limits (`429`) will **not** consume Sentry quota or page you.

---

## 5. Better Stack Uptime Monitoring Setup

Create a free [Better Stack Uptime](https://betterstack.com/uptime) account and add **3 HTTP monitors**. Replace `https://YOUR-FRONTEND-DOMAIN` and `https://YOUR-BACKEND-DOMAIN` with your verified production Vercel and Render URLs.

### Monitor 1 — Frontend Availability
- **URL:** `https://YOUR-FRONTEND-DOMAIN/`
- **Alert trigger:** URL becomes unavailable (HTTP status != 200)
- **Check frequency:** Every **3 minutes** (or 1 minute if your plan allows)
- **Request timeout:** `15 seconds`
- **Confirmation period:** `1–2 minutes` (2 consecutive failed checks from multiple regions to prevent false positives)
- **Purpose:** Detects Vercel outages, broken SSR deploys, DNS/TLS issues, or full site downtime.

### Monitor 2 — Backend Process Liveness
- **URL:** `https://YOUR-BACKEND-DOMAIN/api/health/live`
- **Alert trigger:** HTTP status != 200 (or keyword `"status":"ok"` missing)
- **Check frequency:** Every **3 minutes**
- **Request timeout:** `10 seconds`
- **Confirmation period:** `1–2 minutes`
- **Purpose:** Verifies the Render Express container is running and accepting HTTP connections with **zero** Neon PostgreSQL or Redis I/O. If Monitor 2 fails, Render or the Node.js process itself is down/crashed/OOM-killed.

### Monitor 3 — Backend & Database Readiness
- **URL:** `https://YOUR-BACKEND-DOMAIN/api/health/ready`
- **Alert trigger:** HTTP status != 200 (returns `503` when Neon PostgreSQL is unreachable or times out)
- **Check frequency:** Every **3 minutes**
- **Request timeout:** `15 seconds`
- **Confirmation period:** `1–2 minutes`
- **Important Behavior:**
  - DB healthy + Redis healthy -> `200 OK` (`status: "ready"`)
  - DB healthy + Redis down -> `200 OK` (`status: "degraded"`, `dependencies.redis: "degraded"`) so a temporary Redis outage does **not** falsely declare the portal offline (public reads gracefully fall back to PostgreSQL).
  - DB unavailable -> `503 Service Unavailable` (`status: "unavailable"`) -> triggers Better Stack incident AND logs/reports to Sentry.

### Notification Channels
1. Go to **Better Stack -> On-Call / Integrations**.
2. Enable **Email notifications** (and optionally **Slack**, **Discord**, or **Better Stack Mobile Push**).
3. Ensure **Incident Resolved** notifications are enabled so you know the exact recovery timestamp.

---

## 6. Native Platform Monitoring Checklist

Use the built-in dashboards alongside Sentry and Better Stack (no extra infrastructure required):

- **Vercel Dashboard:**
  - **Deployments -> Build Logs:** Confirm `withSentryConfig` uploads source maps cleanly when `SENTRY_AUTH_TOKEN` is set.
  - **Logs (Runtime Logs):** Filter by `status >= 500` or `/api/*` rewrite errors (`502`/`504`) if frontend cannot reach Render.
- **Render Dashboard:**
  - **Logs:** Search structured JSON logs by `requestId`, `event` (e.g., `api.unhandled_error`, `db.connection.error`, `redis.error`, `http.response.slow`, `server.shutdown.initiated`).
  - **Events:** Check for `Out of Memory (OOM)`, `Deploy failed`, or unexpected container restarts (`SIGKILL` cannot be caught by Node.js and appears here).
  - **Metrics:** Monitor CPU, Memory, and Render Key Value (Redis) memory/evictions.
- **Neon Console:**
  - **Monitoring:** Check active connections, connection pooler usage, compute autosuspend/cold-start latency, and storage limits.

---

## 7. Post-Setup Verification Checklist (Run After Adding Real DSNs)

Perform these safe verification steps in **local development or staging** first (never deliberately crash production):

1. **Verify Backend Health Endpoints Locally:**
   - Start backend locally (`cd backend && npm run dev`).
   - `GET http://localhost:5000/api/health/live` -> expect `200` and `X-Request-Id` response header.
   - `GET http://localhost:5000/api/health/ready` -> expect `200` with `dependencies.database` and `dependencies.redis`.
2. **Verify Real Sentry Event Delivery (Backend):**
   - Temporarily set `SENTRY_DSN` in local `backend/.env` with `SENTRY_ENVIRONMENT=development`.
   - Trigger a safe test event in a one-off local script (or temporary local-only route that you remove before committing) calling `captureBackendException(new Error('Phase 3 Sentry backend test'), { component: 'verification-test' })` followed by `Sentry.flush(2000)`.
   - Confirm the event appears in Sentry (`it-portal-backend`) with `environment: development`, `release`, and **zero** cookies/tokens/passwords.
3. **Verify Real Sentry Event Delivery & Source Maps (Frontend):**
   - Set `NEXT_PUBLIC_SENTRY_DSN` in Vercel Preview (or local `.env.local`) and deploy/build with `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`.
   - Confirm in Sentry (`it-portal-frontend`) that a test client error shows readable `.tsx` stack frames and **no** cookies, auth headers, or user emails.
4. **Verify Better Stack Alerts:**
   - Confirm all 3 Better Stack monitors show green (`Up`) after creation.
   - Use Better Stack's built-in **"Send test alert"** button to verify your email/Slack/mobile notifications work before an actual incident occurs.
