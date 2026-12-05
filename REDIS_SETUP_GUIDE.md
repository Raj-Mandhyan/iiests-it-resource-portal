# Redis Setup & Operations Guide — IT Student Resource Portal

This guide covers provisioning Render Key Value (Redis/Valkey), local Redis setup, environment configuration, connection verification, cache inspection, and outage recovery procedures.

> **Security Rule:** Never commit `.env` files, Redis URLs, or passwords to Git, and never paste credentials into issue trackers or logs.

---

## 1. Render Key Value (Managed Redis/Valkey) Provisioning

1. Log into the **Render Dashboard**.
2. Click **New + → Key Value** (Render's managed Redis/Valkey service).
3. Choose the **exact same Region** as your Express Web Service (`iiests-it-resource-portal`) and as close as possible to your Neon PostgreSQL region to keep cache round trips `< 2ms`.
4. Select an appropriate instance tier:
   - **Free / Starter** for staging and initial functional verification.
   - **Paid persistent tier (e.g., Starter / Standard)** for production — ensure `maxmemory-policy` is set to **`allkeys-lru`** (or `volatile-lru`) so cache pressure evicts old catalog entries rather than rejecting rate-limit or JWT revocation writes!
     > **Important:** Because Redis holds both **catalog caches** AND **JWT revocation / rate-limit keys**, monitor memory utilization closely (keep < 70%). If you scale further, consider separating cache and auth/revocation into dedicated Redis instances or using `volatile-lru` with generous RAM headroom.
5. After creation, open the Key Value instance's **Connect** panel:
   - Copy the **Internal Key Value URL** (format: `redis://red-xxxxxxxxxxxx:6379`) for your Render Web Service — internal traffic stays inside Render's private network with zero egress charges and lowest latency.
   - Use the **External Key Value URL** (`rediss://...`, TLS) only for temporary CLI debugging from your local machine (and restrict IP allowlists in Render Networking!).

---

## 2. Local Redis Setup (Development & Testing)

Choose one of the following options for local development:

### Option A: Docker (Recommended on Windows / macOS / Linux)
```bash
docker run -d --name portal-redis -p 6379:6379 redis:7-alpine --maxmemory 128mb --maxmemory-policy allkeys-lru
```
Verify:
```bash
docker exec -it portal-redis redis-cli ping
# Expected output: PONG
```

### Option B: WSL2 (Windows) / Native Linux
```bash
sudo apt update && sudo apt install -y redis-server
sudo service redis-server start
redis-cli ping
```

Then set `REDIS_URL="redis://127.0.0.1:6379"` in `backend/.env` (untracked by Git).

---

## 3. Required & Optional Environment Variables

Configure these in **Render Dashboard → Web Service → Environment** (and locally in `backend/.env`):

| Variable | Required? | Recommended Production Value | Purpose |
|---|---|---|---|
| `REDIS_URL` | **Yes** | Render Internal Key Value URL (`redis://red-...:6379`) | Shared Redis connection for cache, rate limits, and session revocation |
| `REDIS_COMMAND_TIMEOUT_MS` | Optional | `1000` | Per-command timeout so Redis stalls never hang Express requests |
| `REDIS_CONNECT_TIMEOUT_MS` | Optional | `5000` | Startup socket connect timeout |
| `REDIS_HEALTH_CACHE_MS` | Optional | `10000` | Internal TTL caching Redis health status for `/api/health` |
| `AUTH_REVOCATION_FAIL_MODE` | Optional | `fail-closed` | Returns `503` on protected routes if Redis is down so revoked tokens are never silently accepted |
| `CACHE_TTL_SUBJECTS_LIST` | Optional | `600` (10 min) | TTL for `GET /api/subjects` |
| `CACHE_TTL_SUBJECT_DETAIL` | Optional | `420` (7 min) | TTL for `GET /api/subjects/:id` |
| `CACHE_TTL_RESOURCES_LIST` | Optional | `240` (4 min) | TTL for `GET /api/resources` & `/:id/resources` |
| `CACHE_TTL_RESOURCE_DETAIL` | Optional | `600` (10 min) | TTL for `GET /api/resources/:id` |
| `CACHE_TTL_ADMIN_STATS` | Optional | `120` (2 min) | TTL for `GET /api/resources/stats` |
| `CACHE_TTL_USER_SESSION` | Optional | `180` (3 min) | TTL for minimal user auth cache (`requireAuth`) |

---

## 4. Verifying Redis Connectivity

1. **Startup Logs (Render Logs tab):**
   Look for:
   ```text
   [Redis] Socket connecting to redis://red-xxxxxxxx:6379
   [Redis] Client ready (redis://red-xxxxxxxx:6379)
   ```
   *(Credentials are automatically stripped by `redactRedisTarget()`.)*

2. **Health Endpoint Check:**
   ```bash
   curl -s "https://<your-backend-host>/api/health?fresh=true"
   ```
   Expected response (`200 OK`):
   ```json
   {
     "success": true,
     "message": "API is running",
     "database": "connected",
     "redis": "connected"
   }
   ```

3. **Cache Hit / Miss Header Verification:**
   ```bash
   # First call -> X-Cache: MISS
   curl -i "https://<your-backend-host>/api/subjects?page=1&limit=20" | grep -i x-cache

   # Second call -> X-Cache: HIT
   curl -i "https://<your-backend-host>/api/subjects?page=1&limit=20" | grep -i x-cache
   ```

---

## 5. Cache Inspection & Debugging

> **WARNING:** Never run `KEYS *` in production Redis — it blocks the single-threaded event loop. Always use `SCAN`!

Inspect key namespaces safely using `redis-cli`:
```bash
# Check namespace versions (bumped atomically on every Subject/Resource mutation)
redis-cli MGET portal:v:subjects portal:v:resources

# Safely scan cached catalog keys (non-blocking)
redis-cli --scan --pattern "portal:subjects:*" | head -n 20
redis-cli --scan --pattern "portal:resources:*" | head -n 20

# Inspect TTL of a specific key (seconds remaining)
redis-cli TTL "portal:admin:stats:v1:r1"

# Inspect active distributed rate-limit counters
redis-cli --scan --pattern "rl:*" | head -n 20

# Check Redis memory usage & eviction stats
redis-cli INFO memory | grep -E "used_memory_human|maxmemory_human|maxmemory_policy"
redis-cli INFO stats | grep -E "keyspace_hits|keyspace_misses|evicted_keys"
```

### Emergency Manual Cache Flush (Catalog Only)
Instead of `FLUSHDB` (which would wipe active JWT revocations and rate-limit windows!), bump both catalog version counters atomically:
```bash
redis-cli INCR portal:v:subjects
redis-cli INCR portal:v:resources
```
All cached subject lists, subject details, resource lists, resource details, and admin stats immediately become stale and reload fresh data from Neon PostgreSQL while preserving active JWT revocations and rate limits!

---

## 6. Redis Outage Behaviour & Recovery

The backend implements explicit failure policies so a Redis outage never causes an unrecoverable outage:

| Subsystem | Behaviour When Redis Is Unavailable |
|---|---|
| **Public Read Endpoints** (`/api/subjects*`, `/api/resources*`) | `X-Cache: BYPASS` — bypasses Redis cleanly within 1s timeout and serves fresh data from Neon PostgreSQL (`200 OK`). |
| **Cache Writes** | Non-fatal warning logged; client still receives successful database response. |
| **Rate Limiting** | `ResilientRedisRateLimitStore` transparently falls back to local `MemoryStore` so auth brute-force protection is never disabled. |
| **Protected Auth Routes** (`/api/auth/me`, `/api/profile`, `/api/admin*`) | Checks local revocation map first; when `AUTH_REVOCATION_FAIL_MODE=fail-closed` (default), returns `503 Service Unavailable` rather than silently trusting a potentially revoked token. |

### Recovery Steps
1. Check **Render Dashboard → Key Value → Metrics/Logs** for OOM, restarts, or network issues.
2. Once Render Key Value is healthy, the Express `redis` client automatically reconnects using exponential backoff (200ms → 5s cap) with zero manual restart required.
3. Confirm recovery via `GET /api/health?fresh=true` (`"redis": "connected"`).
4. If an outage lasted longer than a few minutes and Redis lost volatile state, remember that users who logged out *during* the outage should be considered revoked until re-verified; if compromised credentials are suspected, rotate `SESSION_SECRET` to invalidate all active JWTs globally.

---

## 7. Secret Management Best Practices

- Store `REDIS_URL` exclusively in Render's **Environment Variables** vault (or Secret Files) — never in `render.yaml` or `.env.example`.
- Rotate Redis credentials via Render Dashboard if an external URL is ever accidentally exposed, and restart the web service immediately afterward.
- Keep **External Connections** disabled or IP-restricted on Render Key Value when only internal Render services need access.
