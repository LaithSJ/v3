import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** Identical rules to the current site. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/*/checkout", "/*/order", "/*/cart", "/*/account", "/*/auth", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
