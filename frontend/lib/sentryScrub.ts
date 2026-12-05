import type { ErrorEvent } from '@sentry/nextjs';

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

const CREDENTIAL_URL_REGEX = /([a-z][a-z0-9+.-]*:\/\/)([^:@/\s]+):([^@/\s]+)@/gi;

export function redactFrontendCredentials(input: string): string {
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
  if (typeof obj === 'string') return redactFrontendCredentials(obj);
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
 * Overridable via NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE.
 */
export function resolveFrontendTracesSampleRate(): number {
  const raw = process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE;
  if (raw) {
    const parsed = parseFloat(raw);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
      return parsed;
    }
  }
  return process.env.NODE_ENV === 'production' ? 0.05 : 1.0;
}

/**
 * Strip cookies, auth headers, request bodies, session IDs, credentials, and personal user data
 * before any Sentry event leaves the browser or Next.js server/edge runtime.
 */
export function sanitizeFrontendSentryEvent(event: ErrorEvent): ErrorEvent | null {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;

    if (event.request.headers) {
      const cleanedHeaders: Record<string, string> = {};
      for (const [key, val] of Object.entries(event.request.headers)) {
        if (!SENSITIVE_HEADERS.has(key.toLowerCase())) {
          cleanedHeaders[key] = redactFrontendCredentials(String(val));
        }
      }
      event.request.headers = cleanedHeaders;
    }

    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubQueryString(event.request.query_string);
    }

    if (typeof event.request.url === 'string') {
      const [base, query] = event.request.url.split('?');
      const safeBase = redactFrontendCredentials(base);
      event.request.url = query ? `${safeBase}?${scrubQueryString(query)}` : safeBase;
    }
  }

  // Never send sensitive PII (emails, IP addresses, usernames) to external telemetry
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  if (event.message) {
    event.message = redactFrontendCredentials(event.message);
  }

  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (ex.value) {
        ex.value = redactFrontendCredentials(ex.value);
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
      ...(crumb.message ? { message: redactFrontendCredentials(crumb.message) } : {}),
      ...(crumb.data ? { data: scrubRecord(crumb.data) as Record<string, unknown> } : {}),
    }));
  }

  return event;
}
