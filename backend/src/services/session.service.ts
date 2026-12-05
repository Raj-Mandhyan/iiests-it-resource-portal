import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { getRedisClient, isRedisReady, withRedisTimeout } from '../config/redis';
import { CACHE_TTL, CacheKeys, deleteCacheKeys, getCachedJson, setCachedJson } from '../config/cache';

export const JWT_TTL_SECONDS = 24 * 60 * 60; // 24 hours

export interface CachedAuthUser {
  id: string;
  gsuiteEmail: string;
  role: string;
  name: string | null;
}

export interface SessionTokenPayload {
  id: string;
  gsuiteEmail: string;
  email: string;
  role: string;
  jti?: string;
  issuedAtMs?: number;
  iat?: number;
  exp?: number;
}

/**
 * Local in-process revocation maps used:
 * (1) immediately alongside Redis for zero-latency same-instance revocation, and
 * (2) as fallback when REDIS_URL is not configured (e.g., local dev/unit tests).
 */
const localRevokedJtis = new Map<string, number>();        // jti -> expiresAtMs
const localRevokedBefore = new Map<string, number>();      // userId -> revokedBeforeMs

function pruneLocalRevocations(): void {
  const now = Date.now();
  if (localRevokedJtis.size > 5000) {
    for (const [k, exp] of localRevokedJtis.entries()) {
      if (exp <= now) localRevokedJtis.delete(k);
    }
  }
  if (localRevokedBefore.size > 5000) {
    for (const [k, ts] of localRevokedBefore.entries()) {
      if (now - ts > JWT_TTL_SECONDS * 1000 + 60000) localRevokedBefore.delete(k);
    }
  }
}

/**
 * Sign a JWT with a unique `jti` and millisecond `issuedAtMs` for exact revocation checks.
 */
export function signSessionToken(
  user: { id: string; gsuiteEmail: string; role: string },
  secret: string,
  issuedAtMs: number = Date.now()
): { token: string; jti: string } {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      id: user.id,
      gsuiteEmail: user.gsuiteEmail,
      email: user.gsuiteEmail,
      role: user.role,
      issuedAtMs,
    },
    secret,
    {
      expiresIn: JWT_TTL_SECONDS,
      jwtid: jti,
    }
  );
  return { token, jti };
}

/**
 * Build cookie options compatible with the Vercel -> Render same-origin proxy.
 * Uses `sameSite: 'lax'` by default to mitigate CSRF while keeping proxy auth working.
 */
export function getAuthCookieOptions(): {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  maxAge: number;
  path: string;
} {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredSameSite = process.env.COOKIE_SAME_SITE?.toLowerCase();
  let sameSite: 'lax' | 'strict' | 'none' = 'lax';
  if (configuredSameSite === 'strict' || configuredSameSite === 'none' || configuredSameSite === 'lax') {
    sameSite = configuredSameSite;
  }

  return {
    httpOnly: true,
    secure: isProduction || sameSite === 'none',
    sameSite,
    maxAge: JWT_TTL_SECONDS * 1000,
    path: '/',
  };
}

/**
 * Revoke a single JWT by its `jti` (used on logout).
 */
export async function revokeTokenByJti(jti: string, expSeconds?: number): Promise<void> {
  if (!jti) return;
  pruneLocalRevocations();

  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSeconds = expSeconds ? Math.max(60, expSeconds - nowSec + 60) : JWT_TTL_SECONDS + 60;
  localRevokedJtis.set(jti, Date.now() + ttlSeconds * 1000);

  if (isRedisReady()) {
    const client = getRedisClient();
    if (client) {
      try {
        await withRedisTimeout(client.set(CacheKeys.tokenRevoked(jti), '1', { EX: ttlSeconds }));
      } catch (err: any) {
        console.error(`[Session] Failed to persist JTI revocation in Redis: ${err?.message || 'unknown'}`);
      }
    }
  }
}

/**
 * Revoke all tokens for a user issued at or before `cutoffMs` and purge cached user auth record.
 * Used on password change, role change, or account deletion.
 */
export async function revokeAllUserSessions(
  userId: string,
  cutoffMs: number = Date.now()
): Promise<void> {
  if (!userId) return;
  pruneLocalRevocations();

  localRevokedBefore.set(userId, cutoffMs);

  const ttlSeconds = JWT_TTL_SECONDS + 120;
  if (isRedisReady()) {
    const client = getRedisClient();
    if (client) {
      try {
        await withRedisTimeout(
          Promise.all([
            client.set(CacheKeys.userRevokedBefore(userId), String(cutoffMs), { EX: ttlSeconds }),
            client.del(CacheKeys.userSession(userId)),
          ])
        );
      } catch (err: any) {
        console.error(`[Session] Failed to persist user revocation in Redis: ${err?.message || 'unknown'}`);
      }
    }
  }
}

/**
 * Invalidate cached user authorization data (e.g., after profile name update or role change).
 */
export async function invalidateUserAuthCache(userId: string): Promise<void> {
  await deleteCacheKeys(CacheKeys.userSession(userId));
}

export type RevocationCheckResult =
  | { status: 'valid' }
  | { status: 'revoked'; reason: string }
  | { status: 'unverifiable'; reason: string };

/**
 * Verify whether a decoded JWT has been revoked via JTI or user-wide revocation timestamp.
 *
 * Security policy when Redis is unavailable:
 * - Always checks local revocation state first (immediately rejects locally revoked tokens).
 * - If REDIS_URL is configured (distributed mode) and Redis is currently unreachable:
 *   - Default (`AUTH_REVOCATION_FAIL_MODE !== 'local-fallback'`): returns `'unverifiable'`
 *     so `requireAuth` responds with HTTP 503 rather than silently accepting a potentially revoked token.
 *   - If REDIS_URL is not configured at all (local dev without Redis), relies on local revocation map.
 */
export async function checkTokenRevocation(decoded: SessionTokenPayload): Promise<RevocationCheckResult> {
  const tokenIssuedMs =
    typeof decoded.issuedAtMs === 'number'
      ? decoded.issuedAtMs
      : typeof decoded.iat === 'number'
        ? decoded.iat * 1000
        : 0;

  // 1. Check local in-process revocation maps immediately
  if (decoded.jti) {
    const localExp = localRevokedJtis.get(decoded.jti);
    if (localExp && localExp > Date.now()) {
      return { status: 'revoked', reason: 'Token has been revoked.' };
    }
  }

  const localCutoff = localRevokedBefore.get(decoded.id);
  if (localCutoff !== undefined && tokenIssuedMs <= localCutoff) {
    return { status: 'revoked', reason: 'Session invalidated after security update.' };
  }

  // 2. Check distributed Redis revocation store
  const redisConfigured = Boolean(process.env.REDIS_URL?.trim()) || Boolean(getRedisClient());
  if (!redisConfigured) {
    return { status: 'valid' };
  }

  const failMode = (process.env.AUTH_REVOCATION_FAIL_MODE || 'fail-closed').toLowerCase();

  if (!isRedisReady()) {
    if (failMode === 'local-fallback') {
      return { status: 'valid' };
    }
    return {
      status: 'unverifiable',
      reason: 'Authentication revocation store temporarily unavailable.',
    };
  }

  const client = getRedisClient();
  if (!client) {
    return failMode === 'local-fallback'
      ? { status: 'valid' }
      : { status: 'unverifiable', reason: 'Authentication revocation store unavailable.' };
  }

  try {
    const keysToFetch = decoded.jti
      ? [CacheKeys.tokenRevoked(decoded.jti), CacheKeys.userRevokedBefore(decoded.id)]
      : [CacheKeys.userRevokedBefore(decoded.id)];

    const values = await withRedisTimeout(client.mGet(keysToFetch));

    const revokedJtiVal = decoded.jti ? values[0] : null;
    const revokedBeforeRaw = decoded.jti ? values[1] : values[0];

    if (revokedJtiVal) {
      return { status: 'revoked', reason: 'Token has been revoked.' };
    }

    if (revokedBeforeRaw) {
      const revokedBeforeMs = parseInt(revokedBeforeRaw, 10);
      if (!isNaN(revokedBeforeMs) && tokenIssuedMs <= revokedBeforeMs) {
        return { status: 'revoked', reason: 'Session invalidated after security update.' };
      }
    }

    return { status: 'valid' };
  } catch (err: any) {
    console.error(`[Session] Redis revocation lookup failed: ${err?.message || 'unknown'}`);
    if (failMode === 'local-fallback') {
      return { status: 'valid' };
    }
    return {
      status: 'unverifiable',
      reason: 'Authentication revocation store temporarily unavailable.',
    };
  }
}

/**
 * Retrieve minimal authorization user info with short-lived Redis cache.
 * Never caches passwordHash or sensitive profile data.
 */
export async function getAuthenticatedUser(userId: string): Promise<CachedAuthUser | null> {
  const cacheKey = CacheKeys.userSession(userId);
  const cached = await getCachedJson<CachedAuthUser>(cacheKey);
  if (cached && cached.id === userId && cached.role && cached.gsuiteEmail) {
    return cached;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      gsuiteEmail: true,
      role: true,
      name: true,
    },
  });

  if (!user) {
    return null;
  }

  await setCachedJson(cacheKey, user, CACHE_TTL.USER_SESSION);
  return user;
}

/**
 * Clear local revocation maps (for tests).
 */
export function __resetLocalRevocationsForTests(): void {
  localRevokedJtis.clear();
  localRevokedBefore.clear();
}
