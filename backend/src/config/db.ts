import { PrismaClient } from '@prisma/client';
import { logger } from './logger';

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

export const DB_TX_OPTIONS = {
  maxWait: parseInt(process.env.DB_TX_MAX_WAIT_MS || '5000', 10),
  timeout: parseInt(process.env.DB_TX_TIMEOUT_MS || '10000', 10),
} as const;

export const prisma =
  global.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

export function validateDatabasePoolingConfig(): void {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    logger.error({ event: 'db.config.missing' }, 'DATABASE_URL is not configured');
    return;
  }

  try {
    const parsed = new URL(rawUrl);
    const isPoolerHost = parsed.hostname.includes('-pooler');
    const hasPgBouncer = parsed.searchParams.get('pgbouncer') === 'true';
    const hasConnLimit = parsed.searchParams.has('connection_limit');
    const hasPoolTimeout = parsed.searchParams.has('pool_timeout');

    if (isPoolerHost && !hasPgBouncer) {
      logger.warn(
        { event: 'db.config.pooler_missing_pgbouncer' },
        'Neon pooled hostname (-pooler) detected without pgbouncer=true'
      );
    }
    if (!hasConnLimit) {
      logger.info(
        { event: 'db.config.connection_limit_default' },
        'DATABASE_URL does not set connection_limit; using Prisma default'
      );
    }
    if (!hasPoolTimeout) {
      logger.info(
        { event: 'db.config.pool_timeout_default' },
        'DATABASE_URL does not set pool_timeout; using Prisma default (10s)'
      );
    }
  } catch {
    logger.warn({ event: 'db.config.unparseable' }, 'Could not parse DATABASE_URL for pooling diagnostics');
  }
}
