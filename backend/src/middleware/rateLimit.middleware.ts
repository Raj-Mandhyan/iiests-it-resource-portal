import { Request, Response, NextFunction } from 'express';
import rateLimit, {
  Store,
  Options as RateLimitOptions,
  ClientRateLimitInfo,
  IncrementResponse,
  MemoryStore,
} from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { isRedisReady, sendRedisCommand } from '../config/redis';

/**
 * Parse and validate TRUST_PROXY_HOPS safely.
 *
 * Proxy topology notes:
 * - Local dev: 0 hops (direct connection)
 * - Direct Render access: 1 hop (Render reverse proxy)
 * - Vercel Rewrite -> Render Proxy: 2 hops (only set TRUST_PROXY_HOPS=2 after confirming
 *   in Render logs that X-Forwarded-For consistently contains [<client>, <vercel_egress>],
 *   or migrate API to a dedicated subdomain bypassing Vercel rewrites).
 *
 * We never blindly set `trust proxy = true`, which would allow arbitrary X-Forwarded-For spoofing.
 */
export function resolveTrustProxyHops(): number {
  const raw = process.env.TRUST_PROXY_HOPS;
  if (raw !== undefined && raw.trim() !== '') {
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 5) {
      return parsed;
    }
  }
  return process.env.NODE_ENV === 'production' ? 1 : 0;
}

/**
 * Normalize an IP address by stripping IPv6-mapped IPv4 prefixes (::ffff:) and whitespace.
 */
export function normalizeIp(ip?: string | null): string {
  if (!ip) return 'unknown';
  const trimmed = ip.trim();
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

/**
 * Safely extract the client IP using Express's trust-proxy-verified `req.ip`
 * (which walks X-Forwarded-For right-to-left by TRUST_PROXY_HOPS, ignoring client-spoofed leftmost entries).
 *
 * If an authenticated internal proxy secret is configured (PROXY_SHARED_SECRET) and matches
 * `x-proxy-secret`, we may additionally trust `x-vercel-forwarded-for` / `x-real-ip` from Vercel.
 * Without a verified secret, we NEVER trust arbitrary client-supplied forwarding headers.
 */
export function extractClientIp(req: Request): string {
  const sharedSecret = process.env.PROXY_SHARED_SECRET?.trim();
  if (sharedSecret) {
    const providedSecret = req.headers['x-proxy-secret'];
    if (typeof providedSecret === 'string' && providedSecret === sharedSecret) {
      const vercelForwarded = req.headers['x-vercel-forwarded-for'];
      if (typeof vercelForwarded === 'string' && vercelForwarded.trim() !== '') {
        const firstHop = vercelForwarded.split(',')[0];
        return normalizeIp(firstHop);
      }
      const realIp = req.headers['x-real-ip'];
      if (typeof realIp === 'string' && realIp.trim() !== '') {
        return normalizeIp(realIp);
      }
    }
  }

  return normalizeIp(req.ip || req.socket?.remoteAddress || 'unknown');
}

/**
 * Build rate-limit key for IP-based limiters.
 */
export function ipKeyGenerator(req: Request): string {
  return `ip:${extractClientIp(req)}`;
}

/**
 * Build rate-limit key for authenticated user-based limiters (immune to campus NAT sharing).
 */
export function userOrIpKeyGenerator(req: Request): string {
  const userId = (req as any).user?.id;
  if (userId && typeof userId === 'string') {
    return `user:${userId}`;
  }
  return ipKeyGenerator(req);
}

/**
 * Resilient Rate Limit Store:
 * - Primary: RedisStore (via rate-limit-redis) using the shared Redis client so counters
 *   persist across restarts and are shared across multiple Render instances.
 * - Fallback: Local MemoryStore if Redis is disconnected, times out, or errors.
 *
 * Failure policy: Never silently disable auth protection and never return HTTP 500
 * simply because Redis is temporarily unavailable.
 */
export class ResilientRedisRateLimitStore implements Store {
  public readonly prefix: string;
  private readonly redisStore: RedisStore;
  private readonly fallbackStore: MemoryStore;
  private initialized = false;
  private lastWarnAt = 0;

  constructor(prefix: string) {
    this.prefix = prefix;
    this.fallbackStore = new MemoryStore();
    this.redisStore = new RedisStore({
      prefix: `rl:${prefix}:`,
      sendCommand: (...args: string[]) => sendRedisCommand(...args),
    });
  }

  private warnThrottled(message: string): void {
    const now = Date.now();
    if (now - this.lastWarnAt > 30000) {
      this.lastWarnAt = now;
      console.warn(`[RateLimit:${this.prefix}] ${message}`);
    }
  }

  init(options: RateLimitOptions): void {
    this.fallbackStore.init(options);
    // Defer RedisStore script loading safely so initialization never throws when Redis is offline
    if (!this.initialized) {
      this.initialized = true;
      try {
        const maybePromise = this.redisStore.init(options) as unknown as Promise<void> | undefined;
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch((err: Error) => {
            this.warnThrottled(`Redis store init deferred (using memory fallback): ${err.message}`);
          });
        }
      } catch (err: any) {
        this.warnThrottled(`Redis store init failed (using memory fallback): ${err?.message || 'unknown'}`);
      }
    }
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    if (isRedisReady()) {
      try {
        return await this.redisStore.get(key);
      } catch (err: any) {
        this.warnThrottled(`Redis GET failed, falling back to MemoryStore: ${err?.message || 'unknown'}`);
      }
    }
    return this.fallbackStore.get(key);
  }

  async increment(key: string): Promise<IncrementResponse> {
    if (isRedisReady()) {
      try {
        return await this.redisStore.increment(key);
      } catch (err: any) {
        this.warnThrottled(`Redis INCR failed, falling back to MemoryStore: ${err?.message || 'unknown'}`);
      }
    }
    const res = await this.fallbackStore.increment(key);
    return { ...res };
  }

  async decrement(key: string): Promise<void> {
    if (isRedisReady()) {
      try {
        await this.redisStore.decrement(key);
        return;
      } catch (err: any) {
        this.warnThrottled(`Redis DECR failed, falling back to MemoryStore: ${err?.message || 'unknown'}`);
      }
    }
    await this.fallbackStore.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    if (isRedisReady()) {
      try {
        await this.redisStore.resetKey(key);
      } catch {
        // Ignore Redis reset errors on fallback
      }
    }
    await this.fallbackStore.resetKey(key);
  }

  shutdown(): void {
    this.fallbackStore.shutdown();
  }
}

/**
 * Factory for consistent rate limiters with standardized 429 JSON responses and Retry-After header.
 */
export function createRateLimiter(config: {
  name: string;
  windowMs: number;
  max: number;
  message: string;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
}) {
  const store = new ResilientRedisRateLimitStore(config.name);

  return rateLimit({
    windowMs: config.windowMs,
    limit: config.max,
    standardHeaders: true,
    legacyHeaders: false,
    store,
    validate: {
      // We handle IP extraction explicitly via extractClientIp / userOrIpKeyGenerator
      keyGeneratorIpFallback: false,
      xForwardedForHeader: false,
    },
    keyGenerator: config.keyGenerator || ipKeyGenerator,
    skip: config.skip,
    handler: (req: Request, res: Response, _next: NextFunction, options) => {
      const resetTime = (req as any).rateLimit?.resetTime as Date | undefined;
      const retryAfterSeconds = resetTime
        ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(options.windowMs / 1000);

      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        message: config.message,
        retryAfter: retryAfterSeconds,
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Pre-configured Production Rate Limiters (all thresholds env-configurable)
// ---------------------------------------------------------------------------

/** Login protection: 10 attempts / 15 min per client IP (preserves existing baseline) */
export const loginLimiter = createRateLimiter({
  name: 'auth-login',
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_LOGIN_MAX || '10', 10),
  message: 'Too many login attempts. Please try again after 15 minutes.',
  keyGenerator: ipKeyGenerator,
});

/** Registration protection: 5 attempts / 15 min per client IP (preserves existing baseline) */
export const registerLimiter = createRateLimiter({
  name: 'auth-register',
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_REGISTER_MAX || '5', 10),
  message: 'Too many registration attempts. Please try again after 15 minutes.',
  keyGenerator: ipKeyGenerator,
});

/** Password-change protection: 5 attempts / 15 min per authenticated user (prevents bcrypt CPU DoS & brute-force) */
export const changePasswordLimiter = createRateLimiter({
  name: 'auth-change-password',
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_CHANGE_PASSWORD_MAX || '5', 10),
  message: 'Too many password change attempts. Please try again after 15 minutes.',
  keyGenerator: userOrIpKeyGenerator,
});

/** Public read API abuse protection: 180 req / min per IP (comfortable for normal student browsing) */
export const publicReadLimiter = createRateLimiter({
  name: 'public-read',
  windowMs: 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_PUBLIC_READ_MAX || '180', 10),
  message: 'Too many requests. Please slow down and try again shortly.',
  keyGenerator: ipKeyGenerator,
});

/** Search query protection: 60 search requests / min per IP (protects ILIKE / trigram scans) */
export const searchLimiter = createRateLimiter({
  name: 'public-search',
  windowMs: 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_SEARCH_MAX || '60', 10),
  message: 'Too many search requests. Please wait a moment before searching again.',
  keyGenerator: ipKeyGenerator,
  skip: (req: Request) => {
    const search = req.query?.search;
    return !(typeof search === 'string' && search.trim().length > 0);
  },
});

/** Admin mutation protection: 60 mutations / min per authenticated admin user */
export const adminMutationLimiter = createRateLimiter({
  name: 'admin-mutation',
  windowMs: 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_ADMIN_MUTATION_MAX || '60', 10),
  message: 'Too many administrative changes in a short period. Please wait a minute.',
  keyGenerator: userOrIpKeyGenerator,
});
