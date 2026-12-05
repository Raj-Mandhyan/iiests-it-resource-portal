import { Router, Request, Response } from 'express';
import { prisma } from '../config/db';
import { checkRedisHealth } from '../config/redis';
import { logger, sanitizeErrorForLog } from '../config/logger';
import { captureBackendException } from '../instrument';
import { CorrelatedRequest } from '../middleware/requestId.middleware';

const router = Router();

const DB_HEALTH_CACHE_MS = parseInt(process.env.DB_HEALTH_CACHE_MS || '15000', 10);
const DB_HEALTH_TIMEOUT_MS = parseInt(process.env.DB_HEALTH_TIMEOUT_MS || '3000', 10);

let lastDbHealth: { status: 'connected' | 'error'; checkedAt: number } | null = null;
let previousDbStatus: 'connected' | 'error' | null = null;

async function probeDatabase(
  forceFresh: boolean,
  requestId?: string
): Promise<'connected' | 'error'> {
  const now = Date.now();
  if (!forceFresh && lastDbHealth && now - lastDbHealth.checkedAt < DB_HEALTH_CACHE_MS) {
    return lastDbHealth.status;
  }

  let timer: NodeJS.Timeout | undefined;
  let dbStatus: 'connected' | 'error' = 'error';

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Database health check timed out after ${DB_HEALTH_TIMEOUT_MS}ms`)),
        DB_HEALTH_TIMEOUT_MS
      );
      if (typeof timer.unref === 'function') timer.unref();
    });

    await Promise.race([prisma.$queryRaw`SELECT 1`, timeoutPromise]);
    dbStatus = 'connected';

    if (previousDbStatus === 'error') {
      logger.info({ event: 'db.recovered', requestId }, 'PostgreSQL connectivity recovered');
    }
  } catch (error: unknown) {
    dbStatus = 'error';
    logger.error(
      { event: 'health.database.failed', requestId, error: sanitizeErrorForLog(error) },
      'Database readiness check failed'
    );
    captureBackendException(error, {
      component: 'health-check-db',
      requestId,
      route: '/api/health/ready',
      statusCode: 503,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }

  previousDbStatus = dbStatus;
  lastDbHealth = { status: dbStatus, checkedAt: now };
  return dbStatus;
}

/**
 * Liveness probe — verifies the Express process is alive and responsive.
 * Zero PostgreSQL queries, zero Redis I/O, fast constant-time response.
 * Better Stack Monitor 2 target: GET /api/health/live
 */
router.get('/live', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    success: true,
    status: 'ok',
    message: 'API process is alive',
  });
});

/**
 * Readiness probe — verifies critical dependencies (PostgreSQL required; Redis reported separately).
 * A Redis outage marks Redis as `degraded` but keeps HTTP 200 because public reads fall back to PostgreSQL.
 * Better Stack Monitor 3 target: GET /api/health/ready
 */
router.get('/ready', async (req: CorrelatedRequest, res: Response) => {
  const forceFresh = req.query.fresh === 'true';
  const [dbStatus, redisRaw] = await Promise.all([
    probeDatabase(forceFresh, req.requestId),
    checkRedisHealth(forceFresh),
  ]);

  const dbHealthy = dbStatus === 'connected';
  const redisState = redisRaw === 'connected' ? 'healthy' : 'degraded';

  const statusCode = dbHealthy ? 200 : 503;
  const overallStatus = !dbHealthy
    ? 'unavailable'
    : redisState === 'healthy'
      ? 'ready'
      : 'degraded';

  if (!dbHealthy) {
    logger.warn(
      {
        event: 'health.readiness.failed',
        requestId: req.requestId,
        httpStatus: 503,
        database: 'unhealthy',
        redis: redisState,
      },
      'Readiness check returned 503'
    );
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(statusCode).json({
    success: dbHealthy,
    status: overallStatus,
    dependencies: {
      database: dbHealthy ? 'healthy' : 'unhealthy',
      redis: redisState,
    },
  });
});

/**
 * Preserved legacy health endpoint (shares bounded cached probe with /api/health/ready).
 */
router.get('/', async (req: CorrelatedRequest, res: Response) => {
  const forceFresh = req.query.fresh === 'true';
  const [dbStatus, redisStatus] = await Promise.all([
    probeDatabase(forceFresh, req.requestId),
    checkRedisHealth(forceFresh),
  ]);

  const statusCode = dbStatus === 'connected' ? 200 : 503;

  res.setHeader('Cache-Control', 'no-store');
  res.status(statusCode).json({
    success: dbStatus === 'connected',
    message: dbStatus === 'connected' ? 'API is running' : 'Database connectivity degraded',
    database: dbStatus,
    redis: redisStatus,
  });
});

/** Test helper to clear cached health state cleanly between test cases */
export function __resetHealthCacheForTests(): void {
  lastDbHealth = null;
  previousDbStatus = null;
}

export default router;
