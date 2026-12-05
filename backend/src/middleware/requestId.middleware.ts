import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { Sentry } from '../instrument';
import { logger } from '../config/logger';

export interface CorrelatedRequest extends Request {
  requestId?: string;
}

const VALID_REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{8,64}$/;
const SLOW_REQUEST_THRESHOLD_MS = parseInt(
  process.env.SLOW_REQUEST_THRESHOLD_MS || '1500',
  10
);

/**
 * Strip query string and replace raw CUID segments with `:id` so route tags stay low-cardinality
 * and never expose search terms or identifiers.
 */
export function getSanitizedRoute(req: Request): string {
  const baseUrl = req.baseUrl || '';
  const routePath = req.route?.path ? String(req.route.path) : '';
  if (routePath) {
    return `${baseUrl}${routePath}`;
  }
  const rawPath = (req.originalUrl || req.path || '/').split('?')[0];
  return rawPath.replace(/\/c[a-z0-9]{20,29}(?=\/|$)/gi, '/:id');
}

/**
 * Assigns a correlation Request ID (`X-Request-Id`) to every request, binds it to Sentry's
 * isolation scope, and logs structured warnings/errors for slow responses or 5xx outcomes.
 */
export function requestCorrelationMiddleware(
  req: CorrelatedRequest,
  res: Response,
  next: NextFunction
): void {
  const incomingHeader =
    req.headers['x-request-id'] || req.headers['x-render-request-id'];
  const incomingId =
    typeof incomingHeader === 'string' && VALID_REQUEST_ID_REGEX.test(incomingHeader.trim())
      ? incomingHeader.trim()
      : null;

  const requestId = incomingId || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  if (Sentry.isInitialized()) {
    Sentry.getIsolationScope().setTag('request_id', requestId);
    Sentry.getIsolationScope().setTag('http_method', req.method);
  }

  const startHr = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
    const statusCode = res.statusCode;
    const route = getSanitizedRoute(req);

    // Log 5xx responses as errors and slow requests as warnings (avoid noisy spam on healthy 200s)
    if (statusCode >= 500) {
      logger.error(
        {
          event: 'http.response.5xx',
          requestId,
          method: req.method,
          route,
          httpStatus: statusCode,
          durationMs: Math.round(durationMs),
        },
        'HTTP 5xx response sent'
      );
    } else if (durationMs >= SLOW_REQUEST_THRESHOLD_MS) {
      logger.warn(
        {
          event: 'http.response.slow',
          requestId,
          method: req.method,
          route,
          httpStatus: statusCode,
          durationMs: Math.round(durationMs),
        },
        'Slow HTTP response detected'
      );
    }
  });

  next();
}
