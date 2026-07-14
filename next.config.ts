import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 16 blocks cross-origin access to dev resources (the /_next/* client
  // bundles + HMR) by default. The in-IDE browser preview proxies the app from
  // 127.0.0.1, so without allow-listing it the client JS never loads and Client
  // Components (e.g. the login form) don't hydrate — making forms fall back to
  // a native submit (page refresh). Dev-only setting; ignored in production.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    serverActions: {
      allowedOrigins: ["127.0.0.1:3000", "localhost:3000"],
    },
  },
};

export default nextConfig;
