import * as Sentry from '@sentry/nextjs';
import {
  resolveFrontendTracesSampleRate,
  sanitizeFrontendSentryEvent,
} from './lib/sentryScrub';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

try {
  Sentry.init({
    dsn,
    enabled: Boolean(dsn),
    environment:
      process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
      process.env.NEXT_PUBLIC_VERCEL_ENV ||
      process.env.NODE_ENV ||
      'development',
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: resolveFrontendTracesSampleRate(),
    // Disable expensive Session Replay; PII and secrets are stripped in beforeSend
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend: sanitizeFrontendSentryEvent,
  });
} catch {
  // Never allow observability initialization failure to disrupt the frontend UI
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
