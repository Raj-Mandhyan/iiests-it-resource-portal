# Updated Production Architecture — IT Student Resource Portal

This document describes the upgraded production architecture following Redis integration, distributed rate limiting, JWT revocation, database indexing/pagination, and frontend request optimization.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["User Browser (Students / Admins)"]
        SPA["Next.js 16 App Router<br/>• Centralized AuthProvider (1x /auth/me on boot)<br/>• AbortController search & paginated lists<br/>• Cursor-paginated /subjects/[id] resources<br/>• Idle-pausing CursorTrail canvas"]
        ExternalLinks["Direct External Links<br/>(Google Drive PDFs & Profile Photos)"]
    end

    subgraph Vercel["Vercel (Frontend Hosting & Edge Proxy)"]
        CDN["Vercel Edge CDN<br/>Static Shells & JS/CSS Chunks<br/>HTTP Cache-Control on public reads"]
        Rewrite["Next.js Env-Driven Rewrite<br/>/api/:path* → BACKEND_URL/api/:path*<br/>(Fails fast if BACKEND_URL unset on Vercel)"]
        SSR["Vercel Serverless Function<br/>Dynamic SSR: /subjects/[id] (Page 1, limit=20)"]
    end

    subgraph Render["Render Web Service (Express.js 4.19.2 Persistent Node.js)"]
        RProxy["Render Reverse Proxy"]
        MW["Hardened Express Pipeline<br/>• Configurable trust proxy (TRUST_PROXY_HOPS)<br/>• helmet() + compression(>=1KB)<br/>• Strict CORS + CSRF Origin verification<br/>• JSON limit (100kb) + 25s request timeout<br/>• HTTP keepAliveTimeout (65s) > Render 60s"]
        RL["Distributed Rate Limiter<br/>(rate-limit-redis + MemoryStore outage fallback)<br/>Login | Register | ChangePW | Search | PublicRead | Admin"]
        Auth["requireAuth / requireAdmin<br/>1. Verify JWT signature + exp + jti<br/>2. Check Redis revocation (fail-closed 503 if down)<br/>3. Read minimal user from Redis session cache"]
        CacheLayer["Cache-Aside + Single-Flight Engine<br/>• Versioned namespaces (portal:v:subjects, portal:v:resources)<br/>• Deterministic SHA-256 query/page/filter keys<br/>• O(1) atomic INCR invalidation on admin writes<br/>• Graceful BYPASS on Redis outage (never 500)"]
    end

    subgraph Redis["Render Key Value (Redis / Valkey)"]
        R_Cache[("Catalog & Stats Cache<br/>• subjects list/detail (7-10m)<br/>• resources list/detail (4-10m)<br/>• admin stats (2m)")]
        R_Auth[("Auth & Security Store<br/>• auth:user:{id} (3m)<br/>• auth:revoked_jti:{jti} (24h)<br/>• auth:revoked_before:{id} (24h)")]
        R_RL[("Shared Rate-Limit Counters<br/>• rl:auth-login:*<br/>• rl:auth-register:*<br/>• rl:public-read / search / admin")]
    end

    subgraph Neon["Neon PostgreSQL"]
        Pooler["Neon Pooler (PgBouncer Transaction Mode)<br/>DATABASE_URL (?pgbouncer=true&connection_limit=10)"]
        Direct["Neon Direct Endpoint<br/>DIRECT_URL (Prisma Migrations)"]
        PG[("PostgreSQL Primary<br/>• Paginated queries (default 20, max 100)<br/>• Composite B-tree + pg_trgm GIN indexes<br/>• Serializable admin deletion tx")]
    end

    subgraph External["Third-Party File Hosting"]
        GDrive["Google Drive / Docs"]
    end

    SPA -- "Static assets" --> CDN
    SPA -- "/api/* (No homepage /health ping;<br/>1x /auth/me on boot)" --> Rewrite
    SPA -- "Direct /subjects/[id]" --> SSR
    SSR -- "BACKEND_URL/api/subjects/:id?page=1&limit=20" --> RProxy
    Rewrite --> RProxy
    RProxy --> MW
    MW --> RL
    RL <--> R_RL
    RL --> Auth
    Auth <--> R_Auth
    Auth --> CacheLayer
    CacheLayer <--> R_Cache
    CacheLayer -- "Cache MISS / BYPASS or Admin Write" --> Pooler
    Auth -- "User cache MISS" --> Pooler
    Pooler --> PG
    Direct -. "prisma migrate deploy" .-> PG
    ExternalLinks --> GDrive
```

---

## 2. Role of Redis Across Subsystems

### 2.1 Public Read & Admin Stats Caching (`backend/src/config/cache.ts`)
- **Pattern:** Cache-aside with in-process **single-flight request coalescing** (`inFlightRequests` map) to collapse simultaneous misses for the same key into a single PostgreSQL query.
- **Isolation:** Every query parameter (`semester`, `type`, `subjectId`, `search`, `page`, `limit`, `cursor`, `sort`) is normalized and SHA-256 hashed into the cache key so different user filters never collide.
- **Invalidation:** Admin mutations on Subjects or Resources execute atomic `INCR` on `portal:v:subjects` and `portal:v:resources`, invalidating every cached list, filtered search, subject detail, individual resource, and admin stats entry in O(1).
- **Security:** `GET /api/resources/stats` runs `requireAuth` and `requireAdmin` **before** checking Redis and sets `Cache-Control: private, no-store`.
- **Outage Policy:** If Redis is unreachable or exceeds `REDIS_COMMAND_TIMEOUT_MS` (`1000ms`), public read endpoints return `X-Cache: BYPASS` and query Neon PostgreSQL cleanly (`200 OK`).

### 2.2 Authentication & JWT Revocation (`backend/src/services/session.service.ts`)
- **Session Caching:** `requireAuth` verifies the JWT signature/expiration first, verifies revocation state, and then fetches minimal authorization fields (`{ id, gsuiteEmail, role, name }`) from `portal:auth:user:{id}` (`180s` TTL), avoiding `prisma.user.findUnique()` on every authenticated request.
- **Revocation:**
  - `POST /api/auth/logout` writes `portal:auth:revoked_jti:{jti}` with TTL equal to the remaining JWT lifetime.
  - `POST /api/auth/change-password` writes `portal:auth:revoked_before:{userId}` (invalidating all earlier JWTs across all devices) and rotates the active browser's cookie to a fresh token issued strictly after the cutoff.
  - `DELETE /api/admins/:id` and `DELETE /api/admin/juniors/:id` immediately invoke `revokeAllUserSessions(id)` and delete `portal:auth:user:{id}`.
- **Outage Policy:** When `REDIS_URL` is configured and Redis is unreachable, `AUTH_REVOCATION_FAIL_MODE=fail-closed` (default) returns `503 Service Unavailable` on protected routes so a revoked token is never silently trusted.

### 2.3 Distributed Rate Limiting (`backend/src/middleware/rateLimit.middleware.ts`)
- Uses `rate-limit-redis` over the single shared `redis` connection, enabling horizontal scaling across multiple Render instances with shared counters.
- Automatically falls back to local `MemoryStore` during a Redis outage so authentication endpoints remain protected and public reads do not return HTTP 500.

---

## 3. Proxy Architecture Note & Future Dedicated API Subdomain Recommendation

Currently, browser API traffic traverses:
`Browser → Vercel Edge Rewrite (/api/*) → Render Reverse Proxy → Express`

### Limitations of the Current Rewrite Proxy at High Scale (3,000+ Users)
1. **Double-Proxy IP Ambiguity:** Express must trust the exact number of hops (`TRUST_PROXY_HOPS`). Setting `1` sees Vercel's egress IP; setting `2` is only safe if direct `onrender.com` traffic is blocked or authenticated (e.g., via `PROXY_SHARED_SECRET`).
2. **Vercel Quota Burn:** Every API request counts against Vercel Edge Requests and Fast Origin Transfer.
3. **Added Latency & Timeout Coupling:** Every API call incurs an extra TLS hop through Vercel's Edge before reaching Render.

### Recommended Future Upgrade (Not Executed in This Phase — Requires DNS Access)
Point a dedicated custom API subdomain (e.g., `api.<your-domain>`) directly to Render while hosting Next.js at `<your-domain>`:
- Eliminates Vercel Edge Rewrite hop, latency, and Fast Origin Transfer charges.
- Allows `Domain=.<your-domain>; SameSite=Lax; Secure; HttpOnly` cookies directly from Render without cross-site `SameSite=None`.
- Simplifies `TRUST_PROXY_HOPS` unambiguously to `1` (Render Reverse Proxy only).
