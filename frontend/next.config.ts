import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

/**
 * Resolve the backend API origin from environment variables without hardcoding production URLs.
 *
 * Rules:
 * - Vercel Production / Preview (`VERCEL === '1'`): `BACKEND_URL` MUST be explicitly configured
 *   so Preview deployments never silently route traffic to the Production backend.
 * - Local development / local build: uses `BACKEND_URL` if set, otherwise defaults to `http://localhost:5000`.
 */
function resolveBackendDestination(): string {
  const configured = process.env.BACKEND_URL?.trim();

  if (configured) {
    return configured.endsWith("/") ? configured.slice(0, -1) : configured;
  }

  if (process.env.VERCEL === "1") {
    const envLabel = process.env.VERCEL_ENV || process.env.NODE_ENV || "vercel";
    throw new Error(
      `[NextConfig] Missing required BACKEND_URL environment variable for Vercel (${envLabel}) deployment. ` +
        "Configure BACKEND_URL explicitly per environment (Production vs Preview) in Vercel Project Settings."
    );
  }

  return "http://localhost:5000";
}

const backendOrigin = resolveBackendDestination();

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  },
};

const hasSentryBuildAuth = Boolean(
  process.env.SENTRY_AUTH_TOKEN?.trim() &&
    process.env.SENTRY_ORG?.trim() &&
    process.env.SENTRY_PROJECT?.trim()
);

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  // Upload & delete source maps only when build-time credentials are present; never expose SENTRY_AUTH_TOKEN to browser
  sourcemaps: {
    disable: !hasSentryBuildAuth,
    deleteSourcemapsAfterUpload: true,
  },
  telemetry: false,
});
