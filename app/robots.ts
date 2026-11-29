import type { MetadataRoute } from "next";
import { NOINDEX, SITE_URL } from "@/lib/seo";

/**
 * Every Disallow of the live site is kept; /favorites and /404 are added. On a staging build (see lib/seo-flags.ts) everything is disallowed
 * and no sitemap is advertised.
 */
export default function robots(): MetadataRoute.Robots {
  if (NOINDEX) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/*/checkout", "/*/order", "/*/cart", "/*/account", "/*/auth", "/api/", "/*/favorite", "/*/favorites", "/*/404"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
