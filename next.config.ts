import type { NextConfig } from "next";
import path from "path";

const isProd = process.env.NODE_ENV === "production";

/**
 * Practical production CSP for WorkTracker360.
 *
 * Goals: meaningful XSS / clickjacking baselines without breaking Next.js,
 * Supabase Auth (browser client), next/font (self-hosted), or Server Actions.
 *
 * Google Sheets / googleapis run server-side only — not required in browser CSP.
 * next/font/google self-hosts at build time — no fonts.googleapis.com needed.
 *
 * 'unsafe-inline' / 'unsafe-eval' are required for Next.js App Router hydration
 * without a per-request nonce pipeline (kept out of scope for this phase).
 */
function buildContentSecurityPolicy(): string {
  const connectSrc = [
    "'self'",
    "https://*.supabase.co",
    "wss://*.supabase.co",
    // Local HMR / Turbopack websocket in development only
    ...(!isProd
      ? [
          "http://localhost:*",
          "http://127.0.0.1:*",
          "ws://localhost:*",
          "ws://127.0.0.1:*",
        ]
      : []),
  ];

  const directives = [
    "default-src 'self'",
    // Next.js Flight / hydration; tighten later with nonce-based CSP if needed
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    // Tailwind / next/font inject style tags
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(" ")}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Prefer HTTPS for navigations when the app itself is served over HTTPS
    ...(isProd ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

function securityHeaders(): { key: string; value: string }[] {
  const headers: { key: string; value: string }[] = [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(),
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      // Legacy clickjacking defense; CSP frame-ancestors is the modern control
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value: [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "payment=()",
        "usb=()",
        "interest-cohort=()",
      ].join(", "),
    },
    {
      key: "X-DNS-Prefetch-Control",
      value: "off",
    },
  ];

  // HSTS only in production — Vercel (and typical prod) always terminate TLS.
  // Never set on local HTTP; browsers can pin HSTS and break localhost.
  if (isProd) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }

  return headers;
}

const nextConfig: NextConfig = {
  // Next.js 16 blocks cross-origin access to dev resources (the /_next/* client
  // bundles + HMR) by default. The in-IDE browser preview proxies the app from
  // 127.0.0.1, so without allow-listing it the client JS never loads and Client
  // Components (e.g. the login form) don't hydrate — making forms fall back to
  // a native submit (page refresh). Dev-only setting; ignored in production.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Pin Turbopack root to this package (avoids incorrect workspace-root inference)
  turbopack: {
    root: path.join(__dirname),
  },
  experimental: {
    serverActions: {
      allowedOrigins: ["127.0.0.1:3000", "localhost:3000"],
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders(),
      },
    ];
  },
};

export default nextConfig;
