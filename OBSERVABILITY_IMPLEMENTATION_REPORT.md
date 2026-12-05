# Phase 3 — Production Observability Implementation Report
## IT Student Resource Portal

## 1. Executive Summary

Phase 3 implements a minimal, production-grade observability architecture built around **Sentry** (`@sentry/nextjs` + `@sentry/node`), **Pino** structured JSON logging, **Request Correlation IDs (`X-Request-Id`)**, **safe fatal crash & graceful shutdown handling**, and **liveness/readiness health endpoints** designed for **Better Stack** external monitoring.

All Phase 1 (Redis caching, distributed rate limiting, JWT revocation, DB indexes, pagination, security hardening) and Phase 2 (Desktop + Mobile UI redesign) improvements were preserved without altering database schemas, migrations, or authentication behavior. No heavy telemetry stacks (Prometheus, Grafana, Loki, Tempo, Elasticsearch/Kibana) were introduced.

---

## 2. Installed Observability Packages

| Workspace | Package | Version | Purpose |
|---|---|---|---|
| `frontend/` | `@sentry/nextjs` | `^11.23.0` | Next.js 16 browser, Node server, and Edge runtime error/trace capture + build-time source map upload |
| `backend/` | `@sentry/node` | `^11.23.0` | Express, HTTP, Prisma, and Redis instrumentation + fatal error reporting |
| `backend/` | `pino` | `^10.3.1` | Lightweight structured JSON stdout logging with built-in field redaction |

> [!NOTE]
> **Sentry v11 Compatibility Notes Verified During Build:**
> - In `@sentry/nextjs@11.23.0`, `withSentryConfig` is exported from `@sentry/nextjs/config` (rather than the root `@sentry/nextjs` entry).
> - In `@sentry/core@11.23.0`, `sendDefaultPii` was removed from `Options`; PII protection is explicitly enforced by custom `beforeSend` event scrubbers on both frontend and backend.

---

## 3. Files Created & Modified (Phase 3)

### Frontend (`frontend/`)
| File | Status | Purpose |
|---|---|---|
| `frontend/lib/sentryScrub.ts` | **Created** | Shared `sanitizeFrontendSentryEvent` (`beforeSend`) scrubbing cookies, auth headers, request bodies, PII, and credential URLs; `resolveFrontendTracesSampleRate` (default `0.1` prod) |
| `frontend/instrumentation-client.ts` | **Created** | Next.js 16 browser Sentry initialization (`enabled: Boolean(dsn)`, Session Replay disabled, `onRouterTransitionStart = Sentry.captureRouterTransitionStart`) |
| `frontend/sentry.server.config.ts` | **Created** | Next.js Node.js runtime Sentry config with `beforeSend` scrubber |
| `frontend/sentry.edge.config.ts` | **Created** | Next.js Edge runtime Sentry config with `beforeSend` scrubber |
| `frontend/instrumentation.ts` | **Created** | Next.js 16 instrumentation hook loading server/edge Sentry configs and exporting `onRequestError = Sentry.captureRequestError` |
| `frontend/app/error.tsx` | **Created** | Route-level React error boundary capturing unexpected render crashes to Sentry with dark-slate recovery UI |
| `frontend/app/global-error.tsx` | **Created** | Root-level React error boundary capturing catastrophic layout failures to Sentry |
| `frontend/next.config.ts` | **Modified** | Wrapped existing Next.js config (preserving `/api/:path*` rewrite) with `withSentryConfig` from `@sentry/nextjs/config`; uploads & deletes source maps only when `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` + `SENTRY_PROJECT` exist; `telemetry: false` |
| `frontend/lib/api.ts` | **Modified** | Captures unexpected HTTP `>= 500` responses, request timeouts, and network errors to Sentry with backend `X-Request-Id` tag; **never** reports expected `400/401/403/404/429` responses |
| `frontend/.env.example` | **Modified** | Documented public Sentry DSN/sampling vars and private build-only source map secrets |

### Backend (`backend/`)
| File | Status | Purpose |
|---|---|---|
| `backend/src/instrument.ts` | **Created** | Early Sentry initialization (`httpIntegration`, `expressIntegration`, `prismaIntegration`, `redisIntegration`), conservative `tracesSampler` (drops `/api/health/live`), strict `sanitizeBackendSentryEvent` & `redactCredentialsInString`, and `captureBackendException` helper |
| `backend/src/config/logger.ts` | **Created** | Single Pino JSON stdout logger with ISO UTC timestamps, `service`/`env`/`release` base metadata, automatic credential redaction (`password`, `token`, `cookie`, `authorization`, `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, etc.), and `sanitizeErrorForLog` |
| `backend/src/middleware/requestId.middleware.ts` | **Created** | Generates/validates `X-Request-Id` (or `X-Render-Request-Id`), echoes `X-Request-Id` on every response, binds `request_id` to Sentry isolation scope, sanitizes CUIDs in `getSanitizedRoute`, and logs `http.response.5xx` and `http.response.slow` |
| `backend/src/routes/health.routes.ts` | **Modified** | Added `GET /api/health/live` (zero DB/Redis I/O), `GET /api/health/ready` (bounded cached 3s DB check + Redis state returning `200 ready` / `200 degraded` on Redis outage / `503 unavailable` on DB outage + `db.recovered` logging), and preserved backward-compatible `GET /api/health` |
| `backend/src/middleware/error.middleware.ts` | **Modified** | Reports **only** unexpected 5xx errors and Prisma connectivity/pool failures (`P2024`, `P1001`, `P1002`, `P1008`, `P1017`) to Sentry + Pino with `requestId` and `component` tag; strictly ignores expected 4xx client errors |
| `backend/src/config/redis.ts` | **Modified** | Replaced raw `console.*` with structured Pino lifecycle logs (`redis.connecting`, `redis.ready`, `redis.disconnected`, `redis.error`, `redis.connect.failed`, `redis.command.timeout`) and 30s-throttled Sentry capture |
| `backend/src/config/db.ts` | **Modified** | Switched `validateDatabasePoolingConfig()` warnings to structured Pino logs |
| `backend/src/app.ts` | **Modified** | Mounted `requestCorrelationMiddleware`, exposed `X-Request-Id`/`X-Cache`/`Retry-After` in CORS `exposedHeaders`, and logged/captured 25s request timeouts (`http.request.timeout`) |
| `backend/src/server.ts` | **Modified** | Imported `./instrument` on line 1; added structured startup/shutdown logging and safe `uncaughtException`, `unhandledRejection`, `SIGTERM`, and `SIGINT` handlers that flush Sentry (`Sentry.flush(2000)`), close HTTP server, disconnect Redis & Prisma, and exit cleanly (`1` on fatal crash, `0` on graceful signal, with 10s forced-exit failsafe) |
| `backend/.env.example` | **Modified** | Documented Sentry, logging, slow-request, and DB health check tuning variables |
| `backend/tests/observability.test.ts` | **Created** | 12 automated unit & HTTP integration tests covering PII/credential scrubbing, correlation IDs, liveness/readiness probes, Redis degradation, DB failure/recovery, Sentry 4xx/5xx filtering, and structured 5xx logging |

### Documentation (Repository Root)
- `OBSERVABILITY_SETUP_GUIDE.md`
- `INCIDENT_RESPONSE_GUIDE.md`
- `OBSERVABILITY_IMPLEMENTATION_REPORT.md`

---

## 4. Verification & Test Results

All validation commands were executed locally after finalizing the implementation (zero production databases or external services were touched):

| Suite / Command | Result | Details |
|---|---|---|
| `cd backend && npx prisma validate` | **PASS** | Prisma schema valid (unchanged) |
| `cd backend && npm run build` (`prisma generate && tsc`) | **PASS** | 0 TypeScript compilation errors |
| `cd backend && npm test` (`vitest run`) | **PASS (30/30)** | `redis-cache-and-rate-limit.test.ts` (10/10), `auth-security-and-api.test.ts` (8/8), `observability.test.ts` (12/12) |
| `cd frontend && npx tsc --noEmit` | **PASS** | 0 TypeScript errors across app, Sentry configs, instrumentation hooks, and error boundaries |
| `cd frontend && npm run lint` (`eslint`) | **PASS** | 0 errors (1 pre-existing `@next/next/no-img-element` warning in `app/profile/page.tsx`) |
| `cd frontend && npm run build` (`next build`) | **PASS** | Next.js 16.3.0 Turbopack production build + `withSentryConfig` (`runAfterProductionCompile`) succeeded cleanly across all 15 routes |

### Failure Scenarios Verified in Automated Suite (`backend/tests/observability.test.ts`)
- PII/credential redaction (`authorization`, `cookie`, `set-cookie`, `x-proxy-secret`, `x-api-key`, request bodies, user emails/IPs, embedded `postgresql://` and `redis://` URLs).
- `X-Request-Id` generation, valid passthrough, malicious header rejection, and CUID route sanitization.
- `GET /api/health/live` returns `200 OK` with **zero** Prisma or Redis invocations.
- `GET /api/health/ready` returns `200 ready` when DB & Redis healthy.
- `GET /api/health/ready` stays `200 degraded` (`dependencies.redis: "degraded"`) during simulated Redis outage so Better Stack does not falsely report full portal downtime.
- `GET /api/health/ready` returns `503 unavailable` during simulated DB outage, captures `component: "health-check-db"` to Sentry, leaks zero credentials in the HTTP body, and recovers cleanly to `200 ready` once DB responds again.
- Expected client errors (`400`, `401`, `403`, `404`, `429`) are **never** sent to Sentry.
- Unexpected `500` errors and Prisma pool exhaustion (`P2024` -> `503`) **are** captured with `requestId`, sanitized `route`, and `component` tags, and logged as structured JSON (`http.response.5xx` / `db.connection.error`) while returning safe generic production messages.

---

## 5. Remaining Manual Setup Required (Not Yet Live-Verified)

Because local `.env` / `.env.local` do not contain live Sentry DSNs and external SaaS accounts cannot be provisioned automatically from this workspace, **live dashboard delivery has NOT yet been verified**. Complete these steps using `OBSERVABILITY_SETUP_GUIDE.md`:

1. **Create Sentry Projects:** Create `it-portal-frontend` (Next.js) and `it-portal-backend` (Node.js/Express) in Sentry.
2. **Add Vercel Environment Variables:** Configure `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, plus build-only `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT`, then redeploy.
3. **Add Render Environment Variables:** Configure `SENTRY_DSN`, `SENTRY_ENVIRONMENT=production`, `SENTRY_TRACES_SAMPLE_RATE=0.1`, `LOG_LEVEL=info`, then redeploy.
4. **Configure Sentry Alerts:** Enable new-issue and spike email/Slack alerts on both projects.
5. **Create Better Stack Monitors:** Add all 3 monitors (Frontend `/`, Backend `/api/health/live`, Backend `/api/health/ready`) and run a test alert.
6. **Confirm Live Dashboard Events:** Follow Section 7 of `OBSERVABILITY_SETUP_GUIDE.md` in a staging/preview environment to verify real frontend + backend events and readable source-mapped stack traces appear in Sentry.

---

## 6. Known Limitations

- **Uncatchable OS Termination (`SIGKILL` / OOM Kills):** Node.js cannot intercept `SIGKILL` or Linux kernel OOM kills, so Sentry will not receive an exception on an instant OOM termination. Detection relies on **Render Events / Memory Metrics** combined with **Better Stack Monitor 2 (`/api/health/live`)**.
- **Client Ad-Blockers:** Some browser privacy extensions block `*.ingest.sentry.io`, which can suppress browser-side Sentry reports for those users (server-side errors, Vercel logs, and backend Sentry events remain unaffected).
- **Health Cache Window:** `/api/health/ready` caches PostgreSQL status for `DB_HEALTH_CACHE_MS` (default `15s`) to prevent health probes from overloading Neon; short blips under 15s may not trigger a 503 unless `?fresh=true` is queried.
- **No Long-Term Metric Dashboards Yet:** By design for Phase 3, historical latency histograms, custom Prometheus counters, and centralized log retention beyond Render/Vercel plan defaults are deferred to a future phase if traffic scale justifies them.
