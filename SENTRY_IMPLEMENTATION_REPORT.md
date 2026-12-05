# Sentry Implementation Report — IT Student Resource Portal

## 1. Overview

Sentry has been integrated into both halves of the existing production architecture with zero changes to business logic, database schemas/migrations, Redis implementation, authentication/CSRF/rate-limiting behavior, or UI design:

| Service | Framework / Hosting | Sentry Project | Sentry SDK | DSN Env Variable |
|---|---|---|---|---|
| **Frontend** (`frontend/`) | Next.js 16.3.0 / Vercel | `javascript-nextjs` | `@sentry/nextjs` `^11.23.0` | `NEXT_PUBLIC_SENTRY_DSN` |
| **Backend** (`backend/`) | Express.js 4.19.2 + TypeScript / Render | `iiests-portal-backend` | `@sentry/node` `^11.23.0` | `SENTRY_DSN` |

All Sentry initialization and capture calls are fail-safe (`try/catch` guarded and disabled cleanly when DSNs are unset or invalid) so Sentry can never become a critical dependency or crash the application.

---

## 2. Files Created & Modified

### Frontend (`frontend/`)
| File | Action | Purpose |
|---|---|---|
| `frontend/lib/sentryScrub.ts` | **Created / Refined** | `resolveFrontendTracesSampleRate()` (`1.0` dev, `0.05` prod) and `sanitizeFrontendSentryEvent()` (`beforeSend`) scrubbing cookies, auth headers, request bodies, query params, session IDs, tokens, passwords, PII (`email`, `ip_address`, `username`), breadcrumbs, and credential URLs |
| `frontend/instrumentation-client.ts` | **Created / Refined** | Next.js 16 browser Sentry initialization (`NEXT_PUBLIC_SENTRY_DSN`, `replaysSessionSampleRate: 0`, `replaysOnErrorSampleRate: 0`, `onRouterTransitionStart = Sentry.captureRouterTransitionStart`), wrapped in `try/catch` |
| `frontend/sentry.server.config.ts` | **Created / Refined** | Next.js Node.js runtime Sentry config using exclusively `NEXT_PUBLIC_SENTRY_DSN` (prevents accidental pickup of backend `SENTRY_DSN`), wrapped in `try/catch` |
| `frontend/sentry.edge.config.ts` | **Created / Refined** | Next.js Edge runtime Sentry config using exclusively `NEXT_PUBLIC_SENTRY_DSN`, wrapped in `try/catch` |
| `frontend/instrumentation.ts` | **Created** | Next.js 16 `register()` hook loading server/edge Sentry configs and exporting `onRequestError = Sentry.captureRequestError` |
| `frontend/app/error.tsx` | **Created / Refined** | Route-level React error boundary capturing rendering failures to Sentry (fail-safe `try/catch`) with recovery UI |
| `frontend/app/global-error.tsx` | **Created / Refined** | Root-level React error boundary capturing catastrophic layout failures to Sentry (fail-safe `try/catch`) |
| `frontend/next.config.ts` | **Modified** | Preserves `/api/:path*` backend rewrite; wraps config with `withSentryConfig` from `@sentry/nextjs/config` for conditional build-time source map upload and automatic deletion after upload |
| `frontend/lib/api.ts` | **Modified** | Captures unexpected HTTP `>= 500`, timeout, and network API failures to Sentry with backend `X-Request-Id` tag (`request_id`); ignores expected 4xx responses (`400`, `401`, `403`, `404`, `429`); wrapped in `try/catch` |
| `frontend/.env.example` | **Modified** | Placeholders for `NEXT_PUBLIC_SENTRY_DSN`, sampling, and build-time source map secrets (`SENTRY_PROJECT=javascript-nextjs`) |

### Backend (`backend/`)
| File | Action | Purpose |
|---|---|---|
| `backend/src/instrument.ts` | **Created / Refined** | Early `@sentry/node` initialization imported first in `server.ts`. Configures `httpIntegration()`, `expressIntegration({ shouldHandleError: false })`, `prismaIntegration()`, `redisIntegration()`, DSN format validation (`isValidSentryDsn`), `tracesSampler` (`0.05` prod / `1.0` dev, `0` for `/api/health/live`), deep `sanitizeBackendSentryEvent` (`beforeSend`), and fail-safe `captureBackendException` |
| `backend/src/server.ts` | **Modified** | Imports `./instrument` on line 1; captures `uncaughtException`, `unhandledRejection`, and fatal startup errors; flushes Sentry (`Sentry.flush(2000)`) during graceful shutdown |
| `backend/src/middleware/error.middleware.ts` | **Modified** | Preserves centralized Express error handler as the single authoritative error gate: reports unexpected 5xx crashes and Prisma connectivity/pool failures (`P2024`, `P1001`, `P1002`, `P1008`, `P1017`) exactly once with `requestId`, `route`, and `component`; **never** reports expected validation (`400`), auth (`401`/`403`), not-found (`404`), conflict (`409`), payload-limit (`413`), or rate-limit (`429`) responses |
| `backend/src/middleware/requestId.middleware.ts` | **Created** | Assigns/propagates `X-Request-Id`, binds `request_id` and `http_method` to Sentry's isolation scope, and sanitizes CUIDs in route tags |
| `backend/src/app.ts` | **Modified** | Mounts correlation middleware, exposes `X-Request-Id` via CORS, and reports 25s request timeouts to Sentry |
| `backend/src/routes/health.routes.ts` | **Modified** | Reports DB readiness probe failures (`503`) to Sentry (`component: health-check-db`) without leaking credentials |
| `backend/src/config/redis.ts` | **Preserved** | Already captures Redis connection/command errors to Sentry with 30s throttling while preserving graceful PostgreSQL fallback (not modified in this pass) |
| `backend/.env.example` | **Modified** | Placeholders for `SENTRY_DSN` (`iiests-portal-backend`), environment, release, and sampling rate |
| `backend/tests/observability.test.ts` | **Created / Expanded** | 14 automated unit & integration tests covering scrubbing, sampling defaults, invalid-DSN resilience, correlation IDs, health probes, and 4xx vs 5xx Sentry filtering |

> **No public test-error routes were added** to either `frontend/app` or `backend/src/routes`.

---

## 3. Dependencies Installed

No duplicate Sentry SDKs were installed. Verified single official SDK per runtime:

| Package | Workspace | Version |
|---|---|---|
| `@sentry/nextjs` | `frontend/package.json` | `^11.23.0` |
| `@sentry/node` | `backend/package.json` | `^11.23.0` |

*(No Prometheus, Grafana, Loki, or Elasticsearch packages were introduced.)*

---

## 4. Environment Variables Required

### 4.1 Local Development (Placeholders only — never commit `.env` or `.env.local`)
- **`frontend/.env.local`:**
  ```env
  NEXT_PUBLIC_SENTRY_DSN=https://<frontend-key>@o<org>.ingest.sentry.io/<frontend-project-id>
  NEXT_PUBLIC_SENTRY_ENVIRONMENT=development
  # Optional override (defaults to 1.0 in development, 0.05 in production):
  # NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=1.0
  ```
- **`backend/.env`:**
  ```env
  SENTRY_DSN=https://<backend-key>@o<org>.ingest.sentry.io/<backend-project-id>
  SENTRY_ENVIRONMENT=development
  # Optional override (defaults to 1.0 in development, 0.05 in production):
  # SENTRY_TRACES_SAMPLE_RATE=1.0
  ```

### 4.2 Vercel Configuration Instructions (Frontend — Project `javascript-nextjs`)
In **Vercel Dashboard -> Project Settings -> Environment Variables**, configure:

| Variable | Environments | Visibility | Value |
|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | Production, Preview | Public | Frontend DSN for `javascript-nextjs` |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | Production (`production`), Preview (`preview`) | Public | Environment tag |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | Production (`0.05`), Preview (`0.25`) | Public | Optional (defaults to `0.05` in prod) |
| `SENTRY_AUTH_TOKEN` | Production, Preview | **Build-time Secret (NEVER `NEXT_PUBLIC_`)** | Sentry Auth Token with `project:releases`, `project:write`, `org:read` |
| `SENTRY_ORG` | Production, Preview | Build-time | Your Sentry organization slug |
| `SENTRY_PROJECT` | Production, Preview | Build-time | `javascript-nextjs` |

*Do NOT set the backend `SENTRY_DSN` in Vercel.*

### 4.3 Render Configuration Instructions (Backend — Project `iiests-portal-backend`)
In **Render Dashboard -> Backend Web Service -> Environment**, configure:

| Variable | Value | Notes |
|---|---|---|
| `SENTRY_DSN` | Backend DSN for `iiests-portal-backend` | Server-only secret |
| `SENTRY_ENVIRONMENT` | `production` | Separates production from local/staging |
| `SENTRY_TRACES_SAMPLE_RATE` | `0.05` | Optional (defaults to `0.05` when `NODE_ENV=production`) |
| `SENTRY_RELEASE` | *(leave unset)* | Automatically falls back to Render's built-in `RENDER_GIT_COMMIT` |

---

## 5. Source-Map Configuration

Configured in `frontend/next.config.ts` using `withSentryConfig` from `@sentry/nextjs/config`:
- **Conditional activation:** Source map upload is automatically disabled (`sourcemaps.disable: !hasSentryBuildAuth`) when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are not present (e.g., local builds), so builds never fail due to missing tokens.
- **Public protection:** `sourcemaps.deleteSourcemapsAfterUpload: true` deletes `.map` artifacts from the production bundle immediately after uploading to Sentry so original TypeScript source files are never served publicly to browsers.
- **Secret isolation:** `SENTRY_AUTH_TOKEN` is consumed strictly by the build plugin at compile time and never prefixed with `NEXT_PUBLIC_`.

---

## 6. Sampling & Privacy Configuration

### Performance Tracing & Telemetry
- **Development (`NODE_ENV !== 'production'`):** `1.0` (**100%** of transactions traced).
- **Production (`NODE_ENV === 'production'`):** `0.05` (**5%** of transactions traced).
- **Error capture:** **100%** of eligible unexpected errors (subject to Sentry project quotas).
- **Health probe exclusion:** Backend `tracesSampler` explicitly returns `0` for `/api/health/live` so liveness polls never consume tracing quota.
- **Expensive features disabled:** Session Replay (`replaysSessionSampleRate: 0`, `replaysOnErrorSampleRate: 0`) and continuous profiling are disabled.

### Express Error-Handling Middleware Architecture (`@sentry/node` v11)
In `@sentry/node@11.23.0`, `expressIntegration()` automatically captures Express errors by default (and `setupExpressErrorHandler` is deprecated). Because Prisma validation errors (`P2002`, `P2025`, `P2003`) and CORS rejections do not carry HTTP status codes before reaching `errorHandler`, leaving automatic capture enabled would misreport expected 4xx errors as 500 crashes and duplicate 5xx reports. Therefore:
- `Sentry.expressIntegration({ shouldHandleError: false })` keeps Express performance spans active while delegating error capture exclusively to the centralized `errorHandler` mounted last in `backend/src/app.ts`.
- `errorHandler` captures **only** unexpected 5xx crashes and Prisma DB connectivity/pool errors (`P2024`, `P1001`, `P1002`, `P1008`, `P1017`), guaranteeing zero duplicate events and zero 4xx noise.

### Privacy & Scrubbing (`beforeSend`)
Both `sanitizeFrontendSentryEvent` and `sanitizeBackendSentryEvent` strip:
- Headers: `authorization`, `cookie`, `set-cookie`, `x-proxy-secret`, `x-api-key`, `x-csrf-token`
- Request payloads: `request.cookies`, `request.data`, and sensitive query parameters (`token`, `password`, `sessionId`, `secret`, etc.)
- User PII: `user.email`, `user.ip_address`, `user.username`
- Deep fields in `extra`, `contexts`, and `breadcrumbs`: keys matching `password`, `token`, `cookie`, `secret`, `authorization`, `sessionId`/`session_id`, `jti`, `databaseUrl`, `redisUrl`, `apiKey`
- Connection strings: regex redaction of `scheme://user:password@host` (e.g., Neon `postgresql://` and Render `redis://`/`rediss://` URLs) across messages, exception values, headers, URLs, and breadcrumbs.

---

## 7. Testing & Verification Results

### Executed Build, TypeCheck & Automated Test Results
| Check | Command | Result |
|---|---|---|
| Frontend TypeScript check | `cd frontend && npx tsc --noEmit` | **PASS** (0 errors) |
| Frontend ESLint check | `cd frontend && npm run lint` | **PASS** (0 errors; 1 pre-existing `<img>` warning in `app/profile/page.tsx`) |
| Frontend Production Build | `cd frontend && npm run build` | **PASS** (Next.js 16.3.0 Turbopack + `withSentryConfig` succeeded across all 15 routes) |
| Backend Prisma Validation | `cd backend && npx prisma validate` | **PASS** (schema valid, unchanged) |
| Backend TypeScript Build | `cd backend && npm run build` | **PASS** (`prisma generate && tsc`, 0 errors) |
| Backend Test Suite | `cd backend && npm test` | **PASS (32/32 tests across 3 files)** — `redis-cache-and-rate-limit.test.ts` (10/10), `auth-security-and-api.test.ts` (8/8), `observability.test.ts` (14/14) |

### Controlled Local SDK Initialization & Scrubbing Verification (Executed)
Both compiled SDK integrations were verified locally in development mode using an in-memory custom transport (zero external network traffic, zero temporary routes):
- **Backend (`backend/dist/instrument.js`):**
  - `initialized: true`, `devSampleRate: 1`, `eventIdGenerated: true`, `envelopeCaptured: true`, `containsControlledError: true`, `containsRequestIdTag: true`
  - `leaksPassword: false`, `leaksSessionId: false`, `leaksCookie: false`, `leaksDbPass: false`
- **Frontend (`@sentry/nextjs` + `frontend/lib/sentryScrub.ts`):**
  - `initialized: true`, `devSampleRate: 1`, `envelopeCaptured: true`, `containsControlledError: true`
  - `leaksEmail: false`, `leaksIp: false`, `leaksPassword: false`, `leaksSessionId: false`, `leaksCookie: false`, `leaksAuthHeader: false`, `leaksDbPass: false`
- **Resilience check:** `initBackendSentry({ dsn: 'not-a-valid-dsn' })` verified in `observability.test.ts` to never throw and cleanly return `false`.

### Live Dashboard Arrival Status
> [!IMPORTANT]
> **Not yet live-verified in the Sentry web UI** because `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN` are currently unset in local `frontend/.env.local` and `backend/.env` (as expected, since you are configuring the real DSNs). See Section 8 below for the safe 2-step smoke check to confirm events arrive in `javascript-nextjs` and `iiests-portal-backend` once you add your DSNs.

---

## 8. Remaining Manual Configuration

1. **Add Local DSNs (for local development verification):**
   - Set `NEXT_PUBLIC_SENTRY_DSN` in `frontend/.env.local` (DSN from `javascript-nextjs`).
   - Set `SENTRY_DSN` in `backend/.env` (DSN from `iiests-portal-backend`).
2. **Verify Live Arrival in Both Sentry Projects (No Code Edits Needed):**
   - **Backend (`iiests-portal-backend`):** After adding `SENTRY_DSN` to `backend/.env`, run once locally from `backend/`:
     ```powershell
     node -e "const { Sentry, captureBackendException } = require('./dist/instrument.js'); captureBackendException(new Error('Sentry live check: iiests-portal-backend'), { component: 'manual-verification' }); Sentry.flush(3000).then((ok) => console.log('Flushed:', ok));"
     ```
     Confirm the event appears in Sentry project **`iiests-portal-backend`** with `environment: development` and no sensitive headers/cookies.
   - **Frontend (`javascript-nextjs`):** After adding `NEXT_PUBLIC_SENTRY_DSN` to `frontend/.env.local`, run `npm run dev`, open the app in your browser, open DevTools Console, or trigger a one-time server test from `frontend/`:
     ```powershell
     node -e "require('dotenv').config({ path: '.env.local' }); const Sentry = require('@sentry/nextjs'); Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, environment: 'development' }); Sentry.captureException(new Error('Sentry live check: javascript-nextjs')); Sentry.flush(3000).then((ok) => console.log('Flushed:', ok));"
     ```
     Confirm the event appears in Sentry project **`javascript-nextjs`** with no user email/IP/cookies.
3. **Configure Production Environment Variables:**
   - Add Vercel variables from Section 4.2 (including build-only `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT=javascript-nextjs`) and trigger a deployment to confirm source maps upload in Vercel Build Logs.
   - Add Render variables from Section 4.3 (`SENTRY_DSN`, `SENTRY_ENVIRONMENT=production`) and redeploy.
4. **Configure Sentry Issue Alerts:** Enable email/Slack alerts for new production issues and error spikes in both `javascript-nextjs` and `iiests-portal-backend`.

---

## 9. Known Limitations

- **OS-Level Kills (`SIGKILL` / OOM):** Linux kernel OOM kills and `SIGKILL` cannot be caught in Node.js, so Sentry will not receive a crash event for sudden OOM terminations; rely on Render Events & Memory metrics alongside uptime probes for those incidents.
- **Browser Ad-Blockers:** Privacy extensions that block `*.ingest.sentry.io` can prevent browser-side Sentry reports for affected clients (Next.js server runtime errors and Express backend errors remain unaffected).
- **Sentry Ingestion Quotas:** Free/Developer Sentry tiers enforce monthly error and transaction caps; the 5% production trace sample rate (`0.05`), disabled Session Replay, liveness-probe trace exclusion, and 4xx error filtering are specifically tuned to stay well within free-tier quotas.
- **Build-Time Source Maps Require Auth Token:** Without `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` configured in Vercel, browser stack traces will still be captured but will reference minified bundle filenames until source map uploads are enabled.
