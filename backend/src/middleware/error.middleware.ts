import { Response, NextFunction } from 'express';
import { CorrelatedRequest, getSanitizedRoute } from './requestId.middleware';
import { logger, sanitizeErrorForLog } from '../config/logger';
import { captureBackendException } from '../instrument';

export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const PRISMA_DB_FAILURE_CODES = new Set(['P2024', 'P1001', 'P1002', 'P1008', 'P1017']);

export const errorHandler = (
  err: any,
  req: CorrelatedRequest,
  res: Response,
  _next: NextFunction
): void => {
  if (res.headersSent) {
    return;
  }

  const isProduction = process.env.NODE_ENV === 'production';
  const requestId = req.requestId;
  const route = getSanitizedRoute(req);

  // Expected client errors (4xx) — NEVER reported as application crashes to Sentry
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && (err as any).status === 400)) {
    res.status(400).json({
      success: false,
      message: 'Invalid JSON request payload.',
    });
    return;
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({
      success: false,
      message: 'Request payload is too large.',
    });
    return;
  }

  if (err?.message === 'Not allowed by CORS') {
    res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS policy.',
    });
    return;
  }

  if (err?.code === 'P2002') {
    res.status(409).json({
      success: false,
      message: 'A record with this unique field already exists.',
    });
    return;
  }

  if (err?.code === 'P2025') {
    res.status(404).json({
      success: false,
      message: 'The requested record was not found.',
    });
    return;
  }

  if (err?.code === 'P2003') {
    res.status(400).json({
      success: false,
      message: 'Foreign key constraint failed.',
    });
    return;
  }

  // Prisma database connectivity / connection-pool exhaustion -> 503 + Sentry + structured log
  if (err?.code && PRISMA_DB_FAILURE_CODES.has(String(err.code))) {
    logger.error(
      {
        event: 'db.connection.error',
        requestId,
        method: req.method,
        route,
        httpStatus: 503,
        prismaCode: String(err.code),
        error: sanitizeErrorForLog(err),
      },
      'Database connectivity or pool error'
    );

    captureBackendException(err, {
      component: 'prisma-database',
      requestId,
      method: req.method,
      route,
      statusCode: 503,
      extra: { prismaCode: String(err.code) },
    });

    res.status(503).json({
      success: false,
      message: 'Database service temporarily unavailable. Please retry shortly.',
    });
    return;
  }

  const isOperational = err instanceof AppError || err?.isOperational === true;
  const statusCode = isOperational && typeof err.statusCode === 'number' ? err.statusCode : 500;

  // Report ONLY unexpected exceptions or HTTP 5xx server failures to Sentry (never expected 400/401/403/404/429)
  if (!isOperational || statusCode >= 500) {
    logger.error(
      {
        event: 'api.unhandled_error',
        requestId,
        method: req.method,
        route,
        httpStatus: statusCode,
        error: sanitizeErrorForLog(err),
      },
      'Unhandled API error'
    );

    captureBackendException(err, {
      component: 'express-api',
      requestId,
      method: req.method,
      route,
      statusCode,
    });
  } else {
    logger.debug(
      {
        event: 'api.client_error',
        requestId,
        method: req.method,
        route,
        httpStatus: statusCode,
        error: sanitizeErrorForLog(err),
      },
      'Operational client error'
    );
  }

  // SEC-04: Never leak unexpected internal error messages, SQL details, or stack traces in production
  const clientMessage =
    isOperational && statusCode < 500
      ? err.message
      : isProduction
        ? 'Internal Server Error'
        : err?.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message: clientMessage,
    ...(!isProduction && !isOperational && err?.stack ? { stack: err.stack } : {}),
  });
};
