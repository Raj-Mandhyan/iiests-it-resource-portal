# Incident Response Guide — IT Student Resource Portal

This runbook provides a fast, structured workflow to identify **what failed**, **why it failed**, **which infrastructure layer caused it**, and **how to verify recovery** using **Better Stack**, **Sentry**, **Render Logs**, **Vercel Logs**, and **Neon Monitoring**.

---

## 1. Triage Decision Tree

```mermaid
flowchart TD
    A["Alert Received or User Report"] --> B{"Which Better Stack Monitor Failed?"}
    B -->|"Monitor 1: Frontend Down"| C["Check Vercel Status & Deployments"]
    B -->|"Monitor 2: /api/health/live Down"| D["Check Render Service & Events (Crash / OOM / Deploy)"]
    B -->|"Monitor 3: /api/health/ready 503 (Live is 200)"| E["Database Issue -> Check Neon Console & Sentry (health-check-db)"]
    B -->|"All Monitors UP, Errors Reported"| F{"Error Layer?"}
    F -->|"Browser / Next.js UI Crash"| G["Check Sentry Frontend Project + Vercel Runtime Logs"]
    F -->|"API 500 / 503 / Slowness"| H["Check Sentry Backend Project + Render JSON Logs by X-Request-Id"]
    F -->|"Cache Miss / High Latency Only"| I["Check /api/health/ready -> dependencies.redis & Render Key Value"]
```

---

## 2. Quick Incident Lookup Matrix

| Incident Scenario | First Place to Check | Key Signals / Events | Root-Cause Layer | Immediate Action |
|---|---|---|---|---|
| **1. Website completely unavailable** | Better Stack Monitor 1 -> Vercel Dashboard | HTTP 5xx/DNS failure on `/`, failed Vercel deployment | **Vercel / DNS / Next.js build** | Roll back to last healthy deployment in Vercel Dashboard; check [vercel-status.com](https://www.vercel-status.com). |
| **2. Frontend JavaScript / React error** | Sentry (`it-portal-frontend`) -> Vercel Runtime Logs | Stack trace in `app/error.tsx` or `global-error.tsx`, `component: api-client` | **Frontend code** (or upstream API 5xx if `api-client`) | Inspect exact `.tsx` stack frame & `release`; if `http_status >= 500` with `request_id`, jump to Backend logs using that `request_id`. |
| **3. API completely unavailable (502 / 504 / timeout)** | Better Stack Monitor 2 (`/api/health/live`) -> Render Events & Logs | Monitor 2 down; Vercel proxy returns 502/504; Render shows crash/OOM/restart | **Render Web Service or Node.js process** | Check Render Events for OOM kill or bad deploy; inspect last logs before crash; restart or roll back Render deploy. |
| **4. Backend unexpected exception (HTTP 500)** | Sentry (`it-portal-backend`) -> Render JSON Logs | `event: "api.unhandled_error"` + `event: "http.response.5xx"`, `component: "express-api"` | **Backend application code** | Correlate `request_id` between Sentry and Render logs; identify failing `http_route` and `release`; deploy fix or rollback. |
| **5. Database failure (HTTP 503)** | Better Stack Monitor 3 (`/api/health/ready`) -> Neon Console -> Sentry | `/api/health/live` is `200`, `/api/health/ready` is `503`; Sentry `component: "health-check-db"` or `"prisma-database"` (`P2024`, `P1001`, `P1002`, `P1008`, `P1017`) | **Neon PostgreSQL / Connection Pool** | Check Neon status, active connection limits, and pooled `DATABASE_URL` (`pgbouncer=true&connection_limit=...`). Verify recovery via `GET /api/health/ready?fresh=true`. |
| **6. Redis / Valkey failure** | `/api/health/ready` -> Render Logs -> Render Key Value | `/api/health/ready` stays `200` with `status: "degraded"` and `dependencies.redis: "degraded"`; Pino `redis.error` / `redis.command.timeout` | **Render Key Value (Redis)** | Service stays online via PostgreSQL fallback + in-memory rate-limit fallback. Check Render Key Value memory/connection limits and restart/scale Redis if stuck. Watch Neon load while cache is bypassed. |
| **7. Process termination / OOM / Unexpected restart** | Render **Events** -> Render **Metrics** -> Sentry | `server.shutdown.initiated` (graceful `SIGTERM`), `process.uncaught_exception` / `process.unhandled_rejection` (fatal exit `1`), OR sudden restart with **no** shutdown log (= `SIGKILL`/OOM) | **Render container memory / Fatal Node bug** | If `process.uncaught_exception`, fix bug from Sentry stack trace. If silent `SIGKILL`/OOM, inspect Render Memory graph, check large payloads/memory leaks, and increase Render plan if sustained load exceeds RAM. |

---

## 3. Correlating an Incident Across Layers

Every API response includes an **`X-Request-Id`** header (exposed via CORS and automatically captured by `frontend/lib/api.ts` on unexpected 5xx errors). Use three correlation keys to trace any issue in seconds:

### Step A — Request ID Correlation (`X-Request-Id`)
1. **From a Frontend Sentry Error (`component: api-client`):** Copy the `request_id` tag (e.g., `8f3c...`).
2. **In Sentry Backend (`it-portal-backend`):** Search `request_id:8f3c...` to jump directly to the matching Express/Prisma stack trace.
3. **In Render Logs:** Search `8f3c...` to inspect the full Pino JSON log sequence (`api.unhandled_error`, `db.connection.error`, `http.response.5xx`, or `http.response.slow`).

### Step B — UTC Timestamp Correlation
- Better Stack incident timestamps, Sentry event timestamps, and Pino JSON `time` fields are all recorded in **UTC ISO-8601**.
- When an alert fires at e.g. `14:22:05 UTC`, inspect a **±2 minute window** (`14:20`–`14:24 UTC`) in Render Logs, Render Events, and Neon Metrics.

### Step C — Release / Commit Correlation
- Backend logs and Sentry events carry `release` (automatically populated from `RENDER_GIT_COMMIT` on Render unless `SENTRY_RELEASE` is explicitly set).
- Frontend Sentry events carry the deployed Vercel release/commit SHA.
- Compare the `release` tag against recent Git commits and Vercel/Render deploy history to spot regressions immediately.

---

## 4. Key Structured Log Events (Backend Pino JSON)

Search Render logs by `"event"` for rapid filtering:

| `event` | Level | Meaning |
|---|---|---|
| `server.starting` / `server.started` | `info` | Process boot & whether Sentry is enabled |
| `server.shutdown.initiated` / `server.shutdown.completed` | `info` | Clean `SIGTERM`/`SIGINT` or post-crash drain |
| `server.shutdown.forced` | `error` | Shutdown exceeded 10s timeout and forced exit |
| `process.uncaught_exception` / `process.unhandled_rejection` | `fatal` | Uncaught fatal error — flushed to Sentry & exiting `1` for Render auto-restart |
| `api.unhandled_error` | `error` | Unhandled Express route error (`>= 500`) captured in Sentry |
| `http.response.5xx` | `error` | Any HTTP 5xx response with `route`, `durationMs`, `requestId` |
| `http.response.slow` | `warn` | Response exceeded `SLOW_REQUEST_THRESHOLD_MS` (default `1500ms`) |
| `http.request.timeout` | `error` | Request exceeded 25s timeout middleware |
| `db.connection.error` | `error` | Prisma connectivity/pool failure (`P2024`, `P1001`, `P1002`, `P1008`, `P1017`) |
| `health.database.failed` / `health.readiness.failed` | `error` / `warn` | `/api/health/ready` returned `503` |
| `db.recovered` | `info` | PostgreSQL probe transitioned from `error` back to `connected` |
| `redis.ready` / `redis.disconnected` / `redis.error` / `redis.command.timeout` | `info`/`error`/`warn` | Redis connection lifecycle & fallback visibility |

---

## 5. Recovery Verification & Postmortem Checklist

### Confirming Recovery
1. Verify `GET https://YOUR-BACKEND-DOMAIN/api/health/live` returns `200` (`"status": "ok"`).
2. Verify `GET https://YOUR-BACKEND-DOMAIN/api/health/ready?fresh=true` returns `200` (`"status": "ready"`, `database: "healthy"`, `redis: "healthy"`).
3. Confirm Better Stack sends **Incident Resolved** notifications for all affected monitors.
4. Confirm Sentry error rate drops to baseline for 15+ minutes after fix/rollback.
5. Smoke-test public read (`/subjects`) and authenticated flow (`/login` -> `/profile`) without exposing credentials.

### Preventing Recurrence (Lightweight Postmortem)
For any user-facing outage or Sev-1/Sev-2 error spike, record 5 short bullet points:
1. **Timeline (UTC):** Detection time (Better Stack/Sentry), mitigation time, full recovery time.
2. **Impact:** Which endpoints/pages failed and approximate duration.
3. **Root Cause:** Exact layer (Vercel / Render / Neon / Redis / Frontend / Backend) and `release` commit.
4. **Detection Gap (if any):** Did Better Stack or Sentry catch it before users reported it?
5. **Action Item:** One concrete code, config, limit, or alert improvement (plus a regression test in `backend/tests/`).
