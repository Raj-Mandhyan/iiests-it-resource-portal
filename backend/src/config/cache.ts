import crypto from 'crypto';
import { getRedisClient, isRedisReady, withRedisTimeout } from './redis';

/**
 * Centralized TTL configuration (in seconds).
 * All values can be overridden via environment variables without scattering magic numbers.
 */
export const CACHE_TTL = {
  SUBJECTS_LIST: parseInt(process.env.CACHE_TTL_SUBJECTS_LIST || '600', 10),       // 10 min (5-15 min)
  SUBJECT_DETAIL: parseInt(process.env.CACHE_TTL_SUBJECT_DETAIL || '420', 10),     // 7 min (5-10 min)
  RESOURCES_LIST: parseInt(process.env.CACHE_TTL_RESOURCES_LIST || '240', 10),     // 4 min (2-5 min)
  RESOURCE_DETAIL: parseInt(process.env.CACHE_TTL_RESOURCE_DETAIL || '600', 10),   // 10 min (5-15 min)
  ADMIN_STATS: parseInt(process.env.CACHE_TTL_ADMIN_STATS || '120', 10),           // 2 min (1-3 min)
  USER_SESSION: parseInt(process.env.CACHE_TTL_USER_SESSION || '180', 10),         // 3 min (1-5 min)
} as const;

const NAMESPACE_PREFIX = 'portal';
const SUBJECTS_VERSION_KEY = `${NAMESPACE_PREFIX}:v:subjects`;
const RESOURCES_VERSION_KEY = `${NAMESPACE_PREFIX}:v:resources`;

/**
 * Lightweight in-process single-flight map to prevent cache stampedes
 * when many concurrent requests miss the same cache key simultaneously.
 */
const inFlightRequests = new Map<string, Promise<unknown>>();

/**
 * Deterministically hash normalized filter/pagination parameters into a short, isolated cache suffix.
 */
export function hashQueryParams(params: Record<string, unknown>): string {
  const normalized: Record<string, unknown> = {};
  const keys = Object.keys(params).sort();

  for (const key of keys) {
    const val = params[key];
    if (val === undefined || val === null || val === '') continue;
    normalized[key] = typeof val === 'string' ? val.trim().toLowerCase() : val;
  }

  const serialized = JSON.stringify(normalized);
  return crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 16);
}

/**
 * Fetch current version counters for subjects and resources namespaces.
 * Falls back gracefully to '0' if Redis is unavailable (caller will bypass cache).
 */
async function getNamespaceVersions(): Promise<{ sv: string; rv: string } | null> {
  if (!isRedisReady()) return null;
  const client = getRedisClient();
  if (!client) return null;

  try {
    const [sv, rv] = await withRedisTimeout(
      client.mGet([SUBJECTS_VERSION_KEY, RESOURCES_VERSION_KEY])
    );
    return {
      sv: sv || '0',
      rv: rv || '0',
    };
  } catch (err: any) {
    console.warn(`[Cache] Failed to read namespace versions: ${err?.message || 'Unknown error'}`);
    return null;
  }
}

/**
 * Build deterministic, versioned cache keys that automatically isolate query parameters
 * and invalidate atomically on catalog mutations.
 */
export const CacheKeys = {
  subjectsList: (sv: string, rv: string, params: Record<string, unknown>) =>
    `${NAMESPACE_PREFIX}:subjects:v${sv}:r${rv}:list:${hashQueryParams(params)}`,

  subjectDetail: (sv: string, rv: string, subjectId: string, params: Record<string, unknown> = {}) =>
    `${NAMESPACE_PREFIX}:subjects:v${sv}:r${rv}:detail:${subjectId}:${hashQueryParams(params)}`,

  subjectResources: (sv: string, rv: string, subjectId: string, params: Record<string, unknown> = {}) =>
    `${NAMESPACE_PREFIX}:resources:v${rv}:s${sv}:subject:${subjectId}:${hashQueryParams(params)}`,

  resourcesList: (sv: string, rv: string, params: Record<string, unknown>) =>
    `${NAMESPACE_PREFIX}:resources:v${rv}:s${sv}:list:${hashQueryParams(params)}`,

  resourceDetail: (sv: string, rv: string, resourceId: string) =>
    `${NAMESPACE_PREFIX}:resources:v${rv}:s${sv}:item:${resourceId}`,

  adminStats: (sv: string, rv: string) =>
    `${NAMESPACE_PREFIX}:admin:stats:v${sv}:r${rv}`,

  userSession: (userId: string) =>
    `${NAMESPACE_PREFIX}:auth:user:${userId}`,

  userRevokedBefore: (userId: string) =>
    `${NAMESPACE_PREFIX}:auth:revoked_before:${userId}`,

  tokenRevoked: (jti: string) =>
    `${NAMESPACE_PREFIX}:auth:revoked_jti:${jti}`,
};

export interface CacheAsideResult<T> {
  data: T;
  cacheStatus: 'HIT' | 'MISS' | 'BYPASS';
}

/**
 * Generic Cache-Aside helper with:
 * - Graceful fallback to loader (PostgreSQL) when Redis is down or times out
 * - In-process single-flight coalescing to prevent cache stampedes
 * - Non-fatal cache write failure handling
 */
export async function getOrSetCache<T>(
  keyBuilder: (versions: { sv: string; rv: string }) => string,
  ttlSeconds: number,
  loader: () => Promise<T>,
  singleFlightFallbackKey?: string
): Promise<CacheAsideResult<T>> {
  const versions = await getNamespaceVersions();

  // If Redis is unavailable, bypass cache cleanly and execute DB loader (with optional single-flight)
  if (!versions) {
    const sfKey = singleFlightFallbackKey ? `bypass:${singleFlightFallbackKey}` : null;
    if (sfKey && inFlightRequests.has(sfKey)) {
      const data = (await inFlightRequests.get(sfKey)) as T;
      return { data, cacheStatus: 'BYPASS' };
    }

    const promise = loader();
    if (sfKey) inFlightRequests.set(sfKey, promise);
    try {
      const data = await promise;
      return { data, cacheStatus: 'BYPASS' };
    } finally {
      if (sfKey) inFlightRequests.delete(sfKey);
    }
  }

  const cacheKey = keyBuilder(versions);
  const client = getRedisClient();

  // 1. Check Redis
  if (client && isRedisReady()) {
    try {
      const cached = await withRedisTimeout(client.get(cacheKey));
      if (cached !== null && cached !== undefined) {
        return {
          data: JSON.parse(cached) as T,
          cacheStatus: 'HIT',
        };
      }
    } catch (err: any) {
      console.warn(`[Cache] Read failed for ${cacheKey}, falling back to DB: ${err?.message || 'Unknown error'}`);
    }
  }

  // 2. Single-flight deduplication for concurrent misses on the exact same key
  if (inFlightRequests.has(cacheKey)) {
    const data = (await inFlightRequests.get(cacheKey)) as T;
    return { data, cacheStatus: 'MISS' };
  }

  const loadPromise = (async () => {
    const freshData = await loader();

    // 3. Populate cache (non-fatal if write fails)
    if (client && isRedisReady()) {
      try {
        const serialized = JSON.stringify(freshData);
        await withRedisTimeout(client.set(cacheKey, serialized, { EX: ttlSeconds }));
      } catch (err: any) {
        console.warn(`[Cache] Write failed for ${cacheKey}: ${err?.message || 'Unknown error'}`);
      }
    }

    return freshData;
  })();

  inFlightRequests.set(cacheKey, loadPromise);
  try {
    const data = await loadPromise;
    return { data, cacheStatus: 'MISS' };
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

/**
 * Atomically invalidate all Subject and Resource catalog caches (including lists, details,
 * subject-specific resources, individual resources, and admin stats) using O(1) namespace version bumps.
 */
export async function invalidateCatalogCache(scope: 'subject' | 'resource' | 'all' = 'all'): Promise<void> {
  if (!isRedisReady()) return;
  const client = getRedisClient();
  if (!client) return;

  try {
    // Subject mutations affect resource listings (subject name/code/semester + cascade deletes) and stats.
    // Resource mutations affect subject listings (_count.resources), subject detail (included resources), and stats.
    // Bumping both O(1) version counters guarantees zero stale cross-entity data across every filter/page.
    if (scope === 'subject' || scope === 'resource' || scope === 'all') {
      await withRedisTimeout(
        Promise.all([
          client.incr(SUBJECTS_VERSION_KEY),
          client.incr(RESOURCES_VERSION_KEY),
        ])
      );
    }
  } catch (err: any) {
    console.warn(`[Cache] Catalog invalidation warning: ${err?.message || 'Unknown error'}`);
  }
}

/**
 * Read a simple JSON value from Redis with timeout protection.
 */
export async function getCachedJson<T>(key: string): Promise<T | null> {
  if (!isRedisReady()) return null;
  const client = getRedisClient();
  if (!client) return null;

  try {
    const raw = await withRedisTimeout(client.get(key));
    if (raw === null || raw === undefined) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Store a simple JSON value in Redis with TTL and non-fatal error handling.
 */
export async function setCachedJson(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
  if (!isRedisReady()) return false;
  const client = getRedisClient();
  if (!client) return false;

  try {
    await withRedisTimeout(client.set(key, JSON.stringify(value), { EX: ttlSeconds }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete one or more Redis keys safely.
 */
export async function deleteCacheKeys(...keys: string[]): Promise<void> {
  if (keys.length === 0 || !isRedisReady()) return;
  const client = getRedisClient();
  if (!client) return;

  try {
    await withRedisTimeout(client.del(keys));
  } catch (err: any) {
    console.warn(`[Cache] Key deletion warning: ${err?.message || 'Unknown error'}`);
  }
}

/**
 * Clear in-flight tracking (for tests).
 */
export function __resetInFlightForTests(): void {
  inFlightRequests.clear();
}
