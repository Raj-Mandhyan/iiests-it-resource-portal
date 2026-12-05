import dotenv from 'dotenv';
import * as Sentry from '@sentry/node';
import type { ErrorEvent, NodeOptions } from '@sentry/node';

// Ensure environment variables are loaded before Sentry initialization
dotenv.config();

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-proxy-secret',
  'x-api-key',
  'x-csrf-token',
]);

const SENSITIVE_KEY_PATTERN =
  /(pass(word)?|token|cookie|secret|authorization|auth[_-]?(token|header)|session[_-]?id|jti|database[_-]?url|direct[_-]?url|redis[_-]?url|api[_-]?key)/i;

export function isValidSentryDsn(dsn: string | undefined): boolean {
  if (!dsn) return false;
  try {
    const parsed = new URL(dsn);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.username) &&
      Boolean(parsed.hostname) &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

const CREDENTIAL_URL_REGEX = /([a-z][a-z0-9+.-]*:\/\/)([^:@/\s]+):([^@/\s]+)@/gi;

export function redactCredentialsInString(input: string): string {
  return input.replace(CREDENTIAL_URL_REGEX, '$1[REDACTED]:[REDACTED]@');
}

function scrubQueryString(qs: string): string {
  return qs
    .split('&')
    .map((pair) => {
      const idx = pair.indexOf('=');
      if (idx === -1) return pair;
      const key = pair.slice(0, idx);
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return `${key}=[REDACTED]`;
      }
      return pair;
    })
    .join('&');
}

function scrubRecord(obj: unknown, depth = 0): unknown {
  if (depth > 4 || obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return redactCredentialsInString(obj);
  if (Array.isArray(obj)) return obj.map((item) => scrubRecord(item, depth + 1));
  if (typeof obj === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        cleaned[k] = '[REDACTED]';
      } else {
        cleaned[k] = scrubRecord(v, depth + 1);
      }
    }
    return cleaned;
  }
  return obj;
}

/**
 * Resolve conservative performance tracing sample rate:
 * - Production default: 0.05 (5%)
 * - Development default: 1.0 (100%)
 * Overridable via SENTRY_TRACES_SAMPLE_RATE.
 */
export function resolveBackendTracesSampleRate(): number {
  const raw = process.env.SENTRY_TRACES_SAMPLE_RATE;
  if (raw) {
    const parsed = parseFloat(raw);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
      return parsed;
    }
  }
  return process.env.NODE_ENV === 'production' ? 0.05 : 1.0;
}

export function getServiceRelease(): string {
  return (
    process.env.SENTRY_RELEASE?.trim() ||
    process.env.RENDER_GIT_COMMIT?.trim() ||
    'dev'
  );
}

export function getServiceEnvironment(): string {
  return (
    process.env.SENTRY_ENVIRONMENT?.trim() ||
    process.env.NODE_ENV?.trim() ||
    'development'
  );
}

/**
 * Scrub all sensitive headers, request bodies, query params, cookies, session IDs,
 * PII, and embedded connection credentials before transmitting any event to Sentry.
 */
export function sanitizeBackendSentryEvent(event: ErrorEvent): ErrorEvent | null {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;

    if (event.request.headers) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(event.request.headers)) {
        if (!SENSITIVE_HEADERS.has(k.toLowerCase())) {
          cleaned[k] = redactCredentialsInString(String(v));
        }
      }
      event.request.headers = cleaned;
    }

    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubQueryString(event.request.query_string);
    }

    if (typeof event.request.url === 'string') {
      const [base, query] = event.request.url.split('?');
      const safeBase = redactCredentialsInString(base);
      event.request.url = query ? `${safeBase}?${scrubQueryString(query)}` : safeBase;
    }
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  if (event.message) {
    event.message = redactCredentialsInString(event.message);
  }

  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (ex.value) {
        ex.value = redactCredentialsInString(ex.value);
      }
    }
  }

  if (event.extra) {
    event.extra = scrubRecord(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = scrubRecord(event.contexts) as typeof event.contexts;
  }

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      ...(crumb.message ? { message: redactCredentialsInString(crumb.message) } : {}),
      ...(crumb.data ? { data: scrubRecord(crumb.data) as Record<string, unknown> } : {}),
    }));
  }

  return event;
}

/**
 * Initialize Sentry for the Express backend (`iiests-portal-backend`).
 * Wrapped in try/catch so a malformed DSN or SDK error can never crash startup.
 */
export function initBackendSentry(overrides?: Partial<NodeOptions>): boolean {
  const configuredDsn = (overrides?.dsn ?? process.env.SENTRY_DSN)?.trim();
  if (!isValidSentryDsn(configuredDsn)) {
    return false;
  }
  if (Sentry.isInitialized()) {
    return Sentry.isEnabled();
  }

  const baseSampleRate = resolveBackendTracesSampleRate();

  try {
    Sentry.init({
      dsn: configuredDsn,
      enabled: true,
      environment: getServiceEnvironment(),
      release: getServiceRelease(),
      integrations: [
        Sentry.httpIntegration(),
        // Keep Express spans active while delegating error capture to centralized errorHandler
        // so expected 4xx / Prisma P2002 / P2025 / CORS errors are never captured and 5xx are never duplicated.
        Sentry.expressIntegration({ shouldHandleError: false }),
        Sentry.prismaIntegration(),
        Sentry.redisIntegration(),
      ],
      // Conservative transaction sampling (5% prod / 100% dev); drop liveness probes
      tracesSampler: (samplingContext) => {
        const name = String(samplingContext.name || '');
        if (name.includes('/api/health/live')) {
          return 0;
        }
        return baseSampleRate;
      },
      beforeSend: sanitizeBackendSentryEvent,
      ...overrides,
    });

    return Sentry.isEnabled();
  } catch {
    // Sentry must never become a critical dependency or crash application startup
    return false;
  }
}

// Initialize immediately on import (must be imported first in server.ts)
// Skip automatic live Sentry initialization during Vitest unit tests (`NODE_ENV === 'test'`)
if (process.env.NODE_ENV !== 'test') {
  initBackendSentry();
}

export interface BackendSentryContext {
  component: string;
  requestId?: string;
  method?: string;
  route?: string;
  statusCode?: number;
  extra?: Record<string, unknown>;
}

/**
 * Capture an unexpected backend exception with sanitized request & infrastructure correlation tags.
 * Never throws and never attaches request bodies, cookies, JWTs, or personal data.
 */
export function captureBackendException(
  error: unknown,
  context: BackendSentryContext
): string | undefined {
  try {
    if (!Sentry.isInitialized()) {
      return undefined;
    }

    const errObj =
      error instanceof Error
        ? error
        : new Error(redactCredentialsInString(String(error)));

    return Sentry.withScope((scope) => {
      scope.setTag('component', context.component);
      scope.setTag('environment', getServiceEnvironment());
      scope.setTag('release', getServiceRelease());

      if (context.requestId) scope.setTag('request_id', context.requestId);
      if (context.method) scope.setTag('http_method', context.method);
      if (context.route) scope.setTag('http_route', context.route);
      if (context.statusCode !== undefined) {
        scope.setTag('http_status', String(context.statusCode));
      }

      if (context.extra) {
        scope.setContext('diagnostics', scrubRecord(context.extra) as Record<string, unknown>);
      }

      return Sentry.captureException(errObj);
    });
  } catch {
    return undefined;
  }
}

export { Sentry };
