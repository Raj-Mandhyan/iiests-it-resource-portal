import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { ErrorEvent } from '@sentry/node';

// Hoist mocks so imports of app/routes never touch real PostgreSQL or Sentry network
const prismaMock = vi.hoisted(() => ({
  subject: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
  resource: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
  user: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  juniorProfile: { findUnique: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));

const captureSpy = vi.hoisted(() => vi.fn());

vi.mock('../src/config/db', () => ({
  prisma: prismaMock,
  DB_TX_OPTIONS: { maxWait: 5000, timeout: 10000 },
  validateDatabasePoolingConfig: vi.fn(),
}));

vi.mock('../src/instrument', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/instrument')>();
  return {
    ...actual,
    captureBackendException: captureSpy,
  };
});

import app from '../src/app';
import {
  sanitizeBackendSentryEvent,
  redactCredentialsInString,
  resolveBackendTracesSampleRate,
  initBackendSentry,
} from '../src/instrument';
import { logger, sanitizeErrorForLog } from '../src/config/logger';
import {
  requestCorrelationMiddleware,
  getSanitizedRoute,
} from '../src/middleware/requestId.middleware';
import { AppError, errorHandler } from '../src/middleware/error.middleware';
import { __resetHealthCacheForTests } from '../src/routes/health.routes';
import { __setRedisClientForTests, disconnectRedis } from '../src/config/redis';
import { FakeRedisClient } from './helpers/fakeRedis';

describe('Phase 3 Observability: Scrubbing, Correlation IDs, Health Probes & Sentry Filtering', () => {
  let fakeRedis: FakeRedisClient;

  beforeEach(async () => {
    vi.clearAllMocks();
    __resetHealthCacheForTests();
    fakeRedis = new FakeRedisClient();
    __setRedisClientForTests(fakeRedis as any);
  });

  afterEach(async () => {
    await disconnectRedis();
    vi.restoreAllMocks();
  });

  describe('Sentry PII & Credential Scrubbing', () => {
    it('strips cookies, auth headers, request body, user PII, and embedded DB/Redis URLs', () => {
      const event: ErrorEvent = {
        type: undefined,
        message: 'Failed connecting to postgresql://admin:supersecret@db.neon.tech/neondb',
        request: {
          url: 'https://api.example.com/api/auth/login',
          cookies: { token: 'jwt-secret-cookie' },
          data: { email: 'student@iiests.ac.in', password: 'MyPassword123!' },
          headers: {
            authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.secret',
            cookie: 'token=jwt-secret-cookie',
            'set-cookie': 'token=new-secret',
            'x-proxy-secret': 'top-secret-proxy-key',
            'x-api-key': 'secret-api-key',
            'x-request-id': 'req-safe-123456',
            'user-agent': 'vitest-agent',
          },
        },
        user: {
          id: 'u1',
          email: 'student@iiests.ac.in',
          ip_address: '203.0.113.42',
          username: 'student1',
        },
        exception: {
          values: [
            {
              type: 'Error',
              value: 'ECONNREFUSED redis://default:redisPass99@red-abc.render.com:6379',
            },
          ],
        },
      };

      const scrubbed = sanitizeBackendSentryEvent(event);
      expect(scrubbed).not.toBeNull();
      expect(scrubbed?.request?.cookies).toBeUndefined();
      expect(scrubbed?.request?.data).toBeUndefined();
      expect(scrubbed?.request?.headers).toEqual({
        'x-request-id': 'req-safe-123456',
        'user-agent': 'vitest-agent',
      });
      expect(scrubbed?.user?.email).toBeUndefined();
      expect(scrubbed?.user?.ip_address).toBeUndefined();
      expect(scrubbed?.user?.username).toBeUndefined();
      expect(scrubbed?.message).toBe(
        'Failed connecting to postgresql://[REDACTED]:[REDACTED]@db.neon.tech/neondb'
      );
      expect(scrubbed?.exception?.values?.[0]?.value).toBe(
        'ECONNREFUSED redis://[REDACTED]:[REDACTED]@red-abc.render.com:6379'
      );
    });

    it('redacts credentials in log error messages via sanitizeErrorForLog', () => {
      const err = new Error('Connection failed: postgres://user:pass123@host:5432/db');
      const safe = sanitizeErrorForLog(err);
      expect(safe.message).toBe('Connection failed: postgres://[REDACTED]:[REDACTED]@host:5432/db');
      expect(redactCredentialsInString('rediss://default:secret@kv.render.com:6379')).toBe(
        'rediss://[REDACTED]:[REDACTED]@kv.render.com:6379'
      );
    });

    it('scrubs session IDs, tokens, query params, extra, contexts, and breadcrumbs deeply', () => {
      const event: ErrorEvent = {
        type: undefined,
        request: {
          url: 'https://api.example.com/api/auth/verify?token=secret123&page=1',
          query_string: 'token=secret123&sessionId=sess_abc&page=1',
        },
        extra: {
          sessionId: 'sess_xyz',
          jti: 'jwt-id-secret',
          password: 'PlainPassword!',
          safeFlag: true,
        },
        contexts: {
          auth: {
            token: 'eyJ.secret.jwt',
            role: 'JUNIOR',
          },
        },
        breadcrumbs: [
          {
            message: 'Connecting to postgresql://admin:pw@neon.tech/db',
            data: {
              authorization: 'Bearer secret',
              cookie: 'token=abc',
              route: '/api/subjects',
            },
          },
        ],
      };

      const scrubbed = sanitizeBackendSentryEvent(event);
      expect(scrubbed?.request?.query_string).toBe('token=[REDACTED]&sessionId=[REDACTED]&page=1');
      expect(scrubbed?.request?.url).toBe('https://api.example.com/api/auth/verify?token=[REDACTED]&page=1');
      expect(scrubbed?.extra).toEqual({
        sessionId: '[REDACTED]',
        jti: '[REDACTED]',
        password: '[REDACTED]',
        safeFlag: true,
      });
      expect(scrubbed?.contexts?.auth).toEqual({
        token: '[REDACTED]',
        role: 'JUNIOR',
      });
      expect(scrubbed?.breadcrumbs?.[0]?.message).toBe(
        'Connecting to postgresql://[REDACTED]:[REDACTED]@neon.tech/db'
      );
      expect(scrubbed?.breadcrumbs?.[0]?.data).toEqual({
        authorization: '[REDACTED]',
        cookie: '[REDACTED]',
        route: '/api/subjects',
      });
    });

    it('uses 5% tracing in production, 100% in development, and never crashes on invalid DSN', () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevSampleRate = process.env.SENTRY_TRACES_SAMPLE_RATE;

      try {
        delete process.env.SENTRY_TRACES_SAMPLE_RATE;
        process.env.NODE_ENV = 'production';
        expect(resolveBackendTracesSampleRate()).toBe(0.05);

        process.env.NODE_ENV = 'development';
        expect(resolveBackendTracesSampleRate()).toBe(1.0);

        process.env.SENTRY_TRACES_SAMPLE_RATE = '0.2';
        expect(resolveBackendTracesSampleRate()).toBe(0.2);

        // Invalid DSN must never throw or crash the application
        expect(() => initBackendSentry({ dsn: 'not-a-valid-dsn' })).not.toThrow();
        expect(initBackendSentry({ dsn: 'not-a-valid-dsn' })).toBe(false);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevSampleRate === undefined) delete process.env.SENTRY_TRACES_SAMPLE_RATE;
        else process.env.SENTRY_TRACES_SAMPLE_RATE = prevSampleRate;
      }
    });
  });

  describe('Request Correlation IDs & Route Sanitization', () => {
    it('generates X-Request-Id when missing and echoes valid incoming X-Request-Id', async () => {
      const resGenerated = await request(app).get('/api/health/live');
      expect(resGenerated.status).toBe(200);
      expect(resGenerated.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );

      const customId = 'client-trace-2026-abc123';
      const resEchoed = await request(app)
        .get('/api/health/live')
        .set('X-Request-Id', customId);
      expect(resEchoed.status).toBe(200);
      expect(resEchoed.headers['x-request-id']).toBe(customId);

      // Invalid/malicious header must be replaced with a fresh UUID
      const resSanitized = await request(app)
        .get('/api/health/live')
        .set('X-Request-Id', 'bad id <script>');
      expect(resSanitized.status).toBe(200);
      expect(resSanitized.headers['x-request-id']).not.toContain('bad');
      expect(resSanitized.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
    });

    it('sanitizes CUID segments and query strings in route tags', () => {
      const fakeReq = {
        baseUrl: '',
        originalUrl: '/api/subjects/cm0000000000000000000010?search=secret&page=2',
      } as any;
      expect(getSanitizedRoute(fakeReq)).toBe('/api/subjects/:id');
    });
  });

  describe('Health Endpoints: Liveness, Readiness, Redis Degradation & DB Failure/Recovery', () => {
    it('GET /api/health/live returns 200 with zero DB or Redis I/O', async () => {
      const pingSpy = vi.spyOn(fakeRedis, 'ping');
      const res = await request(app).get('/api/health/live');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        status: 'ok',
        message: 'API process is alive',
      });
      expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
      expect(pingSpy).not.toHaveBeenCalled();
    });

    it('GET /api/health/ready returns 200 ready when both DB and Redis are healthy', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);

      const res = await request(app).get('/api/health/ready');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        status: 'ready',
        dependencies: {
          database: 'healthy',
          redis: 'healthy',
        },
      });
      expect(captureSpy).not.toHaveBeenCalled();
    });

    it('GET /api/health/ready stays 200 degraded when Redis fails but DB is healthy', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
      fakeRedis.failAllCommands = true;

      const res = await request(app).get('/api/health/ready?fresh=true');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        status: 'degraded',
        dependencies: {
          database: 'healthy',
          redis: 'degraded',
        },
      });
    });

    it('GET /api/health/ready returns 503 on DB failure, captures to Sentry without leaking secrets, and recovers to 200', async () => {
      prismaMock.$queryRaw.mockRejectedValueOnce(
        new Error('Connection refused postgresql://secretuser:secretpass@db.neon.tech/neondb')
      );

      const failRes = await request(app)
        .get('/api/health/ready?fresh=true')
        .set('X-Request-Id', 'trace-db-down-001');

      expect(failRes.status).toBe(503);
      expect(failRes.body).toEqual({
        success: false,
        status: 'unavailable',
        dependencies: {
          database: 'unhealthy',
          redis: 'healthy',
        },
      });
      // Must never leak credentials or raw error strings to client
      expect(JSON.stringify(failRes.body)).not.toContain('secretpass');
      expect(captureSpy).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          component: 'health-check-db',
          requestId: 'trace-db-down-001',
          route: '/api/health/ready',
          statusCode: 503,
        })
      );

      // Simulate DB recovery
      prismaMock.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
      const recoverRes = await request(app).get('/api/health/ready?fresh=true');
      expect(recoverRes.status).toBe(200);
      expect(recoverRes.body.status).toBe('ready');
    });

    it('preserves legacy GET /api/health contract for backward compatibility', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
      const res = await request(app).get('/api/health?fresh=true');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: 'API is running',
        database: 'connected',
        redis: 'connected',
      });
    });
  });

  describe('Error Filtering & Structured Logging (Expected 4xx vs Unexpected 5xx)', () => {
    function buildErrorTestApp() {
      const testApp = express();
      testApp.use(requestCorrelationMiddleware);

      testApp.get('/err/400', (_req, _res, next) => next(new AppError('Invalid input', 400)));
      testApp.get('/err/401', (_req, _res, next) => next(new AppError('Unauthorized', 401)));
      testApp.get('/err/403', (_req, _res, next) => next(new AppError('Forbidden', 403)));
      testApp.get('/err/404', (_req, _res, next) => next(new AppError('Not found', 404)));
      testApp.get('/err/429', (_req, _res, next) => next(new AppError('Too many requests', 429)));
      testApp.get('/err/prisma-pool', (_req, _res, next) => {
        const err: any = new Error('Timed out fetching a new connection from the connection pool');
        err.code = 'P2024';
        next(err);
      });
      testApp.get('/err/500', (_req, _res, next) => {
        next(new Error('Unexpected crash with secret postgresql://u:p@host/db'));
      });

      testApp.use(errorHandler);
      return testApp;
    }

    it('does NOT report expected 400/401/403/404/429 errors to Sentry', async () => {
      const testApp = buildErrorTestApp();

      for (const code of [400, 401, 403, 404, 429]) {
        const res = await request(testApp).get(`/err/${code}`);
        expect(res.status).toBe(code);
      }

      expect(captureSpy).not.toHaveBeenCalled();
    });

    it('reports unexpected 500 crashes to Sentry with requestId and logs http.response.5xx', async () => {
      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      const logErrorSpy = vi.spyOn(logger, 'error');

      try {
        const testApp = buildErrorTestApp();
        const res = await request(testApp)
          .get('/err/500')
          .set('X-Request-Id', 'trace-500-crash-001');

        expect(res.status).toBe(500);
        expect(res.headers['x-request-id']).toBe('trace-500-crash-001');
        // Production response must NOT leak internal error details or stack trace
        expect(res.body).toEqual({
          success: false,
          message: 'Internal Server Error',
        });

        expect(captureSpy).toHaveBeenCalledTimes(1);
        expect(captureSpy).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({
            component: 'express-api',
            requestId: 'trace-500-crash-001',
            route: '/err/500',
            statusCode: 500,
          })
        );

        expect(logErrorSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            event: 'http.response.5xx',
            requestId: 'trace-500-crash-001',
            httpStatus: 500,
          }),
          'HTTP 5xx response sent'
        );
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });

    it('reports Prisma P2024 pool exhaustion as 503 with prisma-database component tag', async () => {
      const testApp = buildErrorTestApp();
      const res = await request(testApp)
        .get('/err/prisma-pool')
        .set('X-Request-Id', 'trace-prisma-p2024');

      expect(res.status).toBe(503);
      expect(res.body.message).toBe(
        'Database service temporarily unavailable. Please retry shortly.'
      );
      expect(captureSpy).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          component: 'prisma-database',
          requestId: 'trace-prisma-p2024',
          statusCode: 503,
          extra: { prismaCode: 'P2024' },
        })
      );
    });
  });
});
