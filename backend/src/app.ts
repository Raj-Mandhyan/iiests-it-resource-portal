import express, { Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/error.middleware';
import { csrfOriginProtection, isOriginAllowed } from './middleware/csrf.middleware';
import { resolveTrustProxyHops } from './middleware/rateLimit.middleware';
import {
  CorrelatedRequest,
  getSanitizedRoute,
  requestCorrelationMiddleware,
} from './middleware/requestId.middleware';
import { logger } from './config/logger';
import { captureBackendException } from './instrument';
import healthRouter from './routes/health.routes';
import subjectRouter from './routes/subject.routes';
import resourceRouter from './routes/resource.routes';
import authRouter from './routes/auth.routes';
import adminRouter from './routes/admin.routes';
import profileRouter from './routes/profile.routes';

dotenv.config();

const app = express();

// Safe reverse-proxy trust configuration (default 1 on Render, 0 locally; configurable via TRUST_PROXY_HOPS)
app.set('trust proxy', resolveTrustProxyHops());

// Security hardening headers
app.use(helmet());

// HTTP response compression (gzip/deflate for payloads >= 1KB)
app.use(compression({ threshold: 1024 }));

// Request correlation ID (`X-Request-Id`) + Sentry isolation scope binding + slow/5xx structured logging
app.use(requestCorrelationMiddleware);

// Strict CORS configuration (no wildcard localhost allowance in production)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.endsWith('/') ? origin.slice(0, -1) : origin;
      if (isOriginAllowed(normalized)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-Cache', 'Retry-After'],
  })
);

// Explicit JSON body size limit
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '100kb' }));

// Cookie Parser Middleware
app.use(cookieParser());

// Per-request timeout guard so hung upstream dependencies cannot tie up connections indefinitely
const REQUEST_TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT_MS || '25000', 10);
app.use((req: CorrelatedRequest, res: Response, next: NextFunction) => {
  const timer = setTimeout(() => {
    if (!res.headersSent) {
      const route = getSanitizedRoute(req);
      logger.error(
        {
          event: 'http.request.timeout',
          requestId: req.requestId,
          method: req.method,
          route,
          httpStatus: 503,
          timeoutMs: REQUEST_TIMEOUT_MS,
        },
        'HTTP request exceeded timeout limit'
      );
      captureBackendException(new Error(`Request timed out after ${REQUEST_TIMEOUT_MS}ms`), {
        component: 'express-timeout',
        requestId: req.requestId,
        method: req.method,
        route,
        statusCode: 503,
      });

      res.status(503).json({
        success: false,
        message: 'Request timed out. Please retry shortly.',
      });
    }
  }, REQUEST_TIMEOUT_MS);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  res.on('finish', () => clearTimeout(timer));
  res.on('close', () => clearTimeout(timer));
  next();
});

// CSRF / Origin validation on state-changing routes
app.use(csrfOriginProtection);

// Mount routers
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/admins', adminRouter);
app.use('/api/admin', adminRouter);
app.use('/api/profile', profileRouter);
app.use('/api/subjects', subjectRouter);
app.use('/api/resources', resourceRouter);

// Global Error Handler (handles Sentry capture for 5xx/unexpected errors + sanitized JSON contract)
app.use(errorHandler);

export default app;
