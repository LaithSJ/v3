import type { NextConfig } from "next";

/**
 * Content-Security-Policy, in REPORT-ONLY mode: the browser tells /api/csp-report what it would have blocked and blocks nothing,
 * so it cannot break a page. Once the reports are clean, set CSP_MODE=enforce. Scripts need 'unsafe-inline' for Next's own
 * bootstrap code until nonces are added; the rest is already tight (no foreign frames, no plugins, forms and base only to self).
 * Third parties the auth screens use: Cloudflare Turnstile, Google reCAPTCHA v3, Google sign-in. Analytics: Google Analytics 4 and Microsoft Clarity
 * (only the hosts they need; they load only on the real production site, see lib/analytics/config.ts).
 */
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://www.google.com https://www.gstatic.com https://accounts.google.com https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com https://www.gstatic.com",
  "img-src 'self' data: blob: https://www.gstatic.com https://www.google.com https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://c.clarity.ms https://c.bing.com",
  "font-src 'self' data:",
  `connect-src 'self' https://challenges.cloudflare.com https://www.google.com https://www.gstatic.com https://accounts.google.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com${dev ? " ws://localhost:* http://localhost:*" : ""}`,
  "frame-src https://challenges.cloudflare.com https://www.google.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
].join("; ");
const cspHeader = process.env.CSP_MODE === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";

const securityHeaders = [
  { key: cspHeader, value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
];

/**
 * The live site sells these top-ups as card pages (and has them in its sitemap). They are now direct top-ups, which have their own pages,
 * so each old address moves permanently to the page that sells the same thing. Bigo is not buyable at the moment (its supplier is switched
 * off), so its old pages go to the picker, which always exists.
 */
const OLD_TOPUP_CARDS: Record<string, string> = {
  ...Object.fromEntries(
    ["gaming-pubg-60-uc-dt", "gaming-pubg-325-uc-direct-topup", "gaming-pubg-660-uc-direct-topup", "gaming-pubg-1800-uc-direct-topup", "gaming-pubg-3850-uc-direct-topup", "gaming-pubg-8100-uc-direct-topup", "gaming-pubg-first-purchase-pack", "gaming-pubg-prime-1-month-direct-topup"].map((slug) => [slug, "/direct/pubg"]),
  ),
  ...Object.fromEntries([10, 20, 25, 50, 100, 200, 400].map((n) => [`entertainment-bigo-live-bigo-${n}-diamonds-direct-topup`, "/direct"])),
  "entertainment-party-star": "/direct/party-star",
  "entertainment-superlive-super-live": "/direct/superlive",
};

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "egiftly.fra1.cdn.digitaloceanspaces.com", pathname: "/**" },
      { protocol: "https", hostname: "digitaloceanobjects.s3.me-south-1.amazonaws.com", pathname: "/**" },
      { protocol: "https", hostname: "likecard-space.fra1.digitaloceanspaces.com", pathname: "/**" },
      { protocol: "https", hostname: "g2g-assets.ams3.cdn.digitaloceanspaces.com", pathname: "/**" },
      { protocol: "https", hostname: "g2g-assets.ams3.digitaloceanspaces.com", pathname: "/**" },
      { protocol: "https", hostname: "cdn.moogold.com", pathname: "/**" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // Same permanent redirects as the current site, so old links keep their SEO equity.
    return [
      { source: "/:locale(en|ar)/bulk", destination: "/:locale/site/bulk", permanent: true },
      { source: "/:locale(en|ar)/documentation", destination: "/:locale/site/documentation", permanent: true },
      ...Object.entries(OLD_TOPUP_CARDS).map(([slug, to]) => ({ source: `/:locale(en|ar)/card/${slug}`, destination: `/:locale${to}`, permanent: true })),
      // The account area: old and short addresses land on the pages that exist.
      { source: "/:locale(en|ar)/account/direct-topup-orders", destination: "/:locale/account/orders?type=topup", permanent: true },
      { source: "/:locale(en|ar)/account/wallet", destination: "/:locale/account/wallet/fund", permanent: true },
      { source: "/:locale(en|ar)/account", destination: "/:locale/account/orders", permanent: false },
    ];
  },
  async rewrites() {
    return [{ source: "/:locale(en|ar)/site.webmanifest", destination: "/site.webmanifest" }];
  },
};

export default nextConfig;
