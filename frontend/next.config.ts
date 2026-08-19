import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          "https://iiests-it-resource-portal.onrender.com/api/:path*",
      },
    ];
  },
};

export default nextConfig;