// Sentry instrumentation MUST be imported first before Express, Prisma, or Redis
import { Sentry, captureBackendException } from './instrument';
import http from 'http';
import app from './app';
import { prisma, validateDatabasePoolingConfig } from './config/db';
import { connectRedis, disconnectRedis } from './config/redis';
import { logger, sanitizeErrorForLog } from './config/logger';

const PORT = process.env.PORT || 5000;

let activeServer: http.Server | null = null;
let shuttingDown = false;

/**
 * Safely drain connections, flush Sentry events, close Redis & Prisma, and exit cleanly.
 * For fatal crashes (uncaughtException / unhandledRejection), exits with code 1 so Render
 * restarts the container into a clean state rather than running in a corrupted state.
 */
async function gracefulShutdown(reason: string, exitCode: number): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(
    { event: 'server.shutdown.initiated', reason, exitCode },
    'Initiating graceful server shutdown'
  );

  const forceExitTimer = setTimeout(() => {
    logger.error(
      { event: 'server.shutdown.forced', reason },
      'Forced process exit after 10s shutdown timeout'
    );
    process.exit(exitCode || 1);
  }, 10000);
  if (typeof forceExitTimer.unref === 'function') {
    forceExitTimer.unref();
  }

  const closeHttpServer = (): Promise<void> =>
    new Promise((resolve) => {
      if (!activeServer) {
        resolve();
        return;
      }
      activeServer.close(() => {
        logger.info({ event: 'server.http.closed' }, 'Express HTTP server closed');
        resolve();
      });
    });

  try {
    await closeHttpServer();
    await Promise.allSettled([
      Sentry.flush(2000),
      disconnectRedis().then(() =>
        logger.info({ event: 'redis.shutdown.closed' }, 'Redis client disconnected')
      ),
      prisma.$disconnect().then(() =>
        logger.info({ event: 'db.shutdown.closed' }, 'Prisma client disconnected')
      ),
    ]);
  } finally {
    clearTimeout(forceExitTimer);
    logger.info({ event: 'server.shutdown.completed', reason, exitCode }, 'Shutdown complete');
    process.exit(exitCode);
  }
}

// Fatal process error handlers — capture, flush Sentry, log, and exit non-zero for Render restart
process.on('uncaughtException', (err: Error) => {
  logger.fatal(
    { event: 'process.uncaught_exception', error: sanitizeErrorForLog(err) },
    'Uncaught exception detected — terminating process safely'
  );
  captureBackendException(err, { component: 'process-uncaught-exception' });
  void gracefulShutdown('uncaughtException', 1);
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.fatal(
    { event: 'process.unhandled_rejection', error: sanitizeErrorForLog(reason) },
    'Unhandled promise rejection detected — terminating process safely'
  );
  captureBackendException(reason, { component: 'process-unhandled-rejection' });
  void gracefulShutdown('unhandledRejection', 1);
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM', 0);
});

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT', 0);
});

async function startServer() {
  logger.info(
    { event: 'server.starting', sentryEnabled: Sentry.isInitialized() },
    'Starting IT Student Resource Portal backend'
  );

  validateDatabasePoolingConfig();
  await connectRedis();

  const server = app.listen(PORT, () => {
    logger.info(
      { event: 'server.started', port: Number(PORT), sentryEnabled: Sentry.isInitialized() },
      `Server listening on port ${PORT}`
    );
  });

  // HTTP server timeout hardening (keepAliveTimeout > Render's 60s reverse-proxy idle timeout)
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;

  activeServer = server;
}

startServer().catch(async (err) => {
  logger.fatal(
    { event: 'server.startup.fatal', error: sanitizeErrorForLog(err) },
    'Fatal error during server startup'
  );
  captureBackendException(err, { component: 'server-startup' });
  await Sentry.flush(2000);
  process.exit(1);
});
