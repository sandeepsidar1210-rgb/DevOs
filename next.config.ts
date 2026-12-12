import type { NextConfig } from "next";
import { PRIVATE_NO_STORE, securityHeaders } from "./lib/security/headers";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Don't advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  // Security headers and CSP on every response (M10). See lib/security/headers.ts.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders(isDev) },
      { source: "/api/:path*", headers: [PRIVATE_NO_STORE] },
    ];
  },
  turbopack: {
    // Pin the workspace root to this folder. Without it Turbopack picks up a
    // stray package-lock.json in the parent directory and warns on every build.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
