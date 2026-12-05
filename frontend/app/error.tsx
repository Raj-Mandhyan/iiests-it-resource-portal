'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    try {
      Sentry.captureException(error, {
        tags: {
          component: 'next-route-error-boundary',
        },
        extra: {
          digest: error.digest,
        },
      });
    } catch {
      // Sentry must never break error boundary rendering
    }
  }, [error]);

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-slate-800/80 p-6 text-center space-y-4">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-500/12 border border-rose-500/25 text-xs font-medium text-rose-300">
          Application Error
        </span>
        <h1 className="text-xl font-bold text-slate-50">Something went wrong</h1>
        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
          An unexpected error occurred while rendering this page. The issue has been recorded for investigation.
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={reset}
            className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            Try again
          </button>
          <Link
            href="/"
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center"
          >
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
