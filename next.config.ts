import type { NextConfig } from "next";

/**
 * The public address link previews and share links use. NEXT_PUBLIC_SITE_URL wins. On Vercel
 * without it, the deploy's own address: the production domain (a custom domain once one is
 * added) or, for previews, the branch address.
 */
function publicUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  return host ? `https://${host}` : undefined;
}
const SITE_URL = publicUrl();

/**
 * Security headers for every response (docs/SECURITY.md):
 * - CSP: pages load scripts, styles, images, fonts and data only from this site. Inline scripts
 *   stay allowed because Next.js streams its own; nothing else is. vercel.live is the preview
 *   toolbar, which only loads on preview deploys. No other site may frame these pages.
 * - No camera, microphone, location or payment APIs: nothing here uses them.
 * - HSTS for the domain and its subdomains (all served over HTTPS by Vercel).
 */
const dev = process.env.NODE_ENV !== "production";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://vercel.live`,
  "style-src 'self' 'unsafe-inline' https://vercel.live",
  "img-src 'self' data: blob: https://vercel.live https://vercel.com",
  "font-src 'self' data: https://vercel.live https://assets.vercel.com",
  `connect-src 'self' https://vercel.live wss://ws-us3.pusher.com${dev ? " ws:" : ""}`,
  "frame-src https://vercel.live",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The database driver loads at runtime; keep it out of the bundle.
  serverExternalPackages: ["postgres"],
  // The page's CSS (about 15 KB compressed) comes inside the HTML instead of as a separate file,
  // so the first paint never waits on a second download, and a dropped one can't leave the page
  // unstyled. Worth it on slow mobile data; the HTML is cached at the edge either way.
  experimental: { inlineCss: true } as NextConfig["experimental"],
  env: SITE_URL ? { NEXT_PUBLIC_SITE_URL: SITE_URL } : {},
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

export default nextConfig;
