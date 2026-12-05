import { Request, Response, NextFunction } from 'express';
import { AppError } from './error.middleware';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Parse allowed frontend origins from FRONTEND_URL (supports comma-separated list).
 */
export function getAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL || 'http://localhost:3000';
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => (o.endsWith('/') ? o.slice(0, -1) : o));
}

/**
 * Check whether a given Origin string is trusted by our CORS & CSRF policy.
 * In production, localhost origins are NOT allowed unless explicitly listed in FRONTEND_URL.
 */
export function isOriginAllowed(origin: string): boolean {
  const allowedOrigins = getAllowedOrigins();
  if (allowedOrigins.includes(origin)) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production') {
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      return true;
    }
  }

  return false;
}

/**
 * CSRF / Origin verification middleware for cookie-authenticated mutating requests.
 *
 * Works seamlessly with the Vercel -> Render same-origin rewrite proxy:
 * - Rejects explicit cross-site browser requests (`Sec-Fetch-Site: cross-site`).
 * - When `Origin` header is present on a mutating request, validates it against allowed origins
 *   (or the request's own Host for same-origin proxied calls).
 * - When `Origin` is absent but `Referer` is present on a cookie-authenticated mutating request,
 *   validates the Referer's origin.
 */
export function csrfOriginProtection(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return next();
  }

  // Only enforce CSRF checks on cookie-bearing or browser-originated mutating requests
  const hasAuthCookie = Boolean(req.cookies?.token);
  const secFetchSite = req.headers['sec-fetch-site'];
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (hasAuthCookie && typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') {
    res.status(403);
    return next(new AppError('Cross-site request blocked by CSRF protection.', 403));
  }

  if (typeof origin === 'string' && origin.trim() !== '') {
    const normalizedOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;
    if (!isOriginAllowed(normalizedOrigin)) {
      // Also allow exact same-host origin when proxied via Vercel custom domain
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const expectedHttps = host ? `https://${Array.isArray(host) ? host[0] : host}` : null;
      const expectedHttp =
        process.env.NODE_ENV !== 'production' && host
          ? `http://${Array.isArray(host) ? host[0] : host}`
          : null;

      if (normalizedOrigin !== expectedHttps && normalizedOrigin !== expectedHttp) {
        res.status(403);
        return next(new AppError('Request origin is not permitted.', 403));
      }
    }
    return next();
  }

  if (hasAuthCookie && typeof referer === 'string' && referer.trim() !== '') {
    try {
      const refOrigin = new URL(referer).origin;
      if (!isOriginAllowed(refOrigin)) {
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const expectedHttps = host ? `https://${Array.isArray(host) ? host[0] : host}` : null;
        if (refOrigin !== expectedHttps) {
          res.status(403);
          return next(new AppError('Request referer origin is not permitted.', 403));
        }
      }
    } catch {
      res.status(403);
      return next(new AppError('Invalid request referer header.', 403));
    }
  }

  next();
}
