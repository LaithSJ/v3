import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "egiftly.fra1.cdn.digitaloceanspaces.com", pathname: "/**" },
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
    ];
  },
  async rewrites() {
    return [{ source: "/:locale(en|ar)/site.webmanifest", destination: "/site.webmanifest" }];
  },
};

export default nextConfig;
