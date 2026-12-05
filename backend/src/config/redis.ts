import { createClient, RedisClientType } from 'redis';
import { logger, sanitizeErrorForLog } from './logger';
import { captureBackendException } from '../instrument';

export type AppRedisClient = RedisClientType<any, any, any>;

const DEFAULT_COMMAND_TIMEOUT_MS = parseInt(process.env.REDIS_COMMAND_TIMEOUT_MS || '1000', 10);
const DEFAULT_CONNECT_TIMEOUT_MS = parseInt(process.env.REDIS_CONNECT_TIMEOUT_MS || '5000', 10);
const HEALTH_CACHE_TTL_MS = parseInt(process.env.REDIS_HEALTH_CACHE_MS || '10000', 10);
const SENTRY_ERROR_THROTTLE_MS = 30000;

let redisClient: AppRedisClient | null = null;
let connectPromise: Promise<boolean> | null = null;
let isShuttingDown = false;
let lastHealthCheck: { status: 'connected' | 'disconnected' | 'unconfigured'; checkedAt: number } | null = null;
let lastSentryCaptureAt = 0;

/**
 * Safely redact credentials from a Redis URL for diagnostic logs.
 * Never returns passwords, usernames, or auth tokens.
 */
function redactRedisTarget(url?: string): string {
  if (!url) return 'unconfigured';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}:${parsed.port || '6379'}`;
  } catch {
    return '[invalid-redis-url]';
  }
}

function captureRedisIncidentThrottled(err: unknown, reason: string): void {
  const now = Date.now();
  if (now - lastSentryCaptureAt < SENTRY_ERROR_THROTTLE_MS) return;
  lastSentryCaptureAt = now;
  captureBackendException(err, {
    component: 'redis',
    extra: { reason },
  });
}

/**
 * Bound any Redis operation with a strict timeout so outages never hang HTTP requests.
 */
export async function withRedisTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number = DEFAULT_COMMAND_TIMEOUT_MS
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const timeoutErr = new Error(`Redis command timed out after ${timeoutMs}ms`);
      logger.warn({ event: 'redis.command.timeout', timeoutMs }, 'Redis command timed out');
      captureRedisIncidentThrottled(timeoutErr, 'command_timeout');
      reject(timeoutErr);
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  });

  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Create (or return existing) shared Redis client instance without connecting yet.
 */
export function getRedisClient(): AppRedisClient | null {
  if (redisClient) {
    return redisClient;
  }

  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) {
    return null;
  }

  const isTls = redisUrl.startsWith('rediss://');
  const safeTarget = redactRedisTarget(redisUrl);

  const client: AppRedisClient = createClient({
    url: redisUrl,
    socket: {
      connectTimeout: DEFAULT_CONNECT_TIMEOUT_MS,
      ...(isTls ? { tls: true } : {}),
      reconnectStrategy: (retries: number) => {
        if (isShuttingDown) {
          return false;
        }
        const delay = Math.min(200 * Math.pow(2, retries), 5000);
        if (retries === 0 || retries % 5 === 0) {
          logger.warn(
            { event: 'redis.reconnecting', attempt: retries + 1, delayMs: delay, target: safeTarget },
            'Redis reconnecting'
          );
        }
        return delay;
      },
    },
  });

  client.on('connect', () => {
    logger.info({ event: 'redis.connecting', target: safeTarget }, 'Redis socket connecting');
  });

  client.on('ready', () => {
    lastHealthCheck = { status: 'connected', checkedAt: Date.now() };
    logger.info({ event: 'redis.ready', target: safeTarget }, 'Redis client ready');
  });

  client.on('reconnecting', () => {
    lastHealthCheck = { status: 'disconnected', checkedAt: Date.now() };
  });

  client.on('end', () => {
    lastHealthCheck = { status: 'disconnected', checkedAt: Date.now() };
    logger.info({ event: 'redis.disconnected', target: safeTarget }, 'Redis connection closed');
  });

  client.on('error', (err: Error) => {
    lastHealthCheck = { status: 'disconnected', checkedAt: Date.now() };
    logger.error(
      { event: 'redis.error', target: safeTarget, error: sanitizeErrorForLog(err) },
      'Redis client error'
    );
    captureRedisIncidentThrottled(err, 'client_error');
  });

  redisClient = client;
  return redisClient;
}

export function isRedisReady(): boolean {
  return Boolean(redisClient && redisClient.isReady);
}

/**
 * Controlled startup connection lifecycle.
 * Safe to call multiple times — deduplicates concurrent connect attempts.
 * Never throws on failure so the HTTP server can still boot with graceful degradation.
 */
export async function connectRedis(): Promise<boolean> {
  isShuttingDown = false;
  const client = getRedisClient();
  if (!client) {
    logger.warn({ event: 'redis.unconfigured' }, 'REDIS_URL is not configured; running in degraded mode');
    return false;
  }

  if (client.isReady) {
    return true;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      if (!client.isOpen) {
        await withRedisTimeout(client.connect(), DEFAULT_CONNECT_TIMEOUT_MS + 1000);
      }
      return client.isReady;
    } catch (err: unknown) {
      logger.error(
        { event: 'redis.connect.failed', error: sanitizeErrorForLog(err) },
        'Initial Redis connection failed; continuing in degraded mode'
      );
      captureRedisIncidentThrottled(err, 'connect_failed');
      return false;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function disconnectRedis(): Promise<void> {
  isShuttingDown = true;
  if (!redisClient) return;

  const client = redisClient;
  redisClient = null;
  connectPromise = null;
  lastHealthCheck = null;

  try {
    if (client.isOpen) {
      await withRedisTimeout(client.quit(), 3000);
    }
  } catch {
    try {
      client.destroy();
    } catch {
      // Ignore destroy errors during shutdown
    }
  }
}

export async function checkRedisHealth(forceFresh = false): Promise<'connected' | 'disconnected' | 'unconfigured'> {
  if (!process.env.REDIS_URL?.trim() && !redisClient) {
    return 'unconfigured';
  }

  const now = Date.now();
  if (!forceFresh && lastHealthCheck && now - lastHealthCheck.checkedAt < HEALTH_CACHE_TTL_MS) {
    return lastHealthCheck.status;
  }

  if (!redisClient || !redisClient.isReady) {
    lastHealthCheck = { status: 'disconnected', checkedAt: now };
    return 'disconnected';
  }

  try {
    const pong = await withRedisTimeout(redisClient.ping(), DEFAULT_COMMAND_TIMEOUT_MS);
    const status = pong === 'PONG' ? 'connected' : 'disconnected';
    lastHealthCheck = { status, checkedAt: now };
    return status;
  } catch {
    lastHealthCheck = { status: 'disconnected', checkedAt: now };
    return 'disconnected';
  }
}

export async function sendRedisCommand(...args: string[]): Promise<any> {
  const client = getRedisClient();
  if (!client || !client.isReady) {
    throw new Error('Redis client is not ready');
  }
  return withRedisTimeout(client.sendCommand(args), DEFAULT_COMMAND_TIMEOUT_MS);
}

export function __setRedisClientForTests(client: AppRedisClient | null): void {
  redisClient = client;
  connectPromise = null;
  lastHealthCheck = null;
  lastSentryCaptureAt = 0;
  isShuttingDown = false;
}
