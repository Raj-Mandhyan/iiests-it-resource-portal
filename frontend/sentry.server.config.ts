import * as Sentry from '@sentry/nextjs';
import {
  resolveFrontendTracesSampleRate,
  sanitizeFrontendSentryEvent,
} from './lib/sentryScrub';

// Use ONLY NEXT_PUBLIC_SENTRY_DSN so Next.js server runtime always reports to `javascript-nextjs`
// and never accidentally picks up the backend project's SENTRY_DSN.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

try {
  Sentry.init({
    dsn,
    enabled: Boolean(dsn),
    environment:
      process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV ||
      'development',
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,
    tracesSampleRate: resolveFrontendTracesSampleRate(),
    beforeSend: sanitizeFrontendSentryEvent,
  });
} catch {
  // Never allow observability initialization failure to crash Next.js server rendering
}
