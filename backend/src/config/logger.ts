import pino from 'pino';
import {
  getServiceEnvironment,
  getServiceRelease,
  redactCredentialsInString,
} from '../instrument';

const level =
  process.env.LOG_LEVEL?.trim() ||
  (process.env.NODE_ENV === 'test' ? 'silent' : process.env.NODE_ENV === 'production' ? 'info' : 'debug');

/**
 * Single lightweight structured JSON logger (Pino) writing to stdout so Render captures logs natively.
 * Automatically redacts credentials, tokens, cookies, passwords, and connection strings.
 */
export const logger = pino({
  level,
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: 'it-resource-portal-backend',
    env: getServiceEnvironment(),
    release: getServiceRelease(),
  },
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: {
    paths: [
      'password',
      'passwordHash',
      'currentPassword',
      'newPassword',
      'token',
      'cookie',
      'cookies',
      'authorization',
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["set-cookie"]',
      'req.headers["x-proxy-secret"]',
      'DATABASE_URL',
      'DIRECT_URL',
      'REDIS_URL',
      'SESSION_SECRET',
      'SENTRY_AUTH_TOKEN',
    ],
    censor: '[REDACTED]',
  },
});

/**
 * Extract safe, non-PII diagnostic fields from any thrown error for structured logs.
 */
export function sanitizeErrorForLog(err: unknown): {
  name: string;
  code?: string;
  message: string;
} {
  if (err instanceof Error) {
    const anyErr = err as Error & { code?: string };
    return {
      name: err.name || 'Error',
      ...(anyErr.code ? { code: String(anyErr.code) } : {}),
      message: redactCredentialsInString(err.message || 'Unknown error'),
    };
  }
  return {
    name: 'UnknownError',
    message: redactCredentialsInString(String(err)),
  };
}
