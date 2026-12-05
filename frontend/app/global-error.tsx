'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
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
          component: 'next-global-error-boundary',
        },
        extra: {
          digest: error.digest,
        },
      });
    } catch {
      // Sentry must never break root error boundary rendering
    }
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-[#090d16] text-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-slate-800 p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-50">Unexpected Application Failure</h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            A critical rendering error occurred. Please reload or try again shortly.
          </p>
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
          >
            Reload Page
          </button>
        </div>
      </body>
    </html>
  );
}
