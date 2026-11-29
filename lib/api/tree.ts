import { cacheLife, cacheTag } from "next/cache";
import { ApiError, apiFetch } from "./client";
import { z } from "zod";
import type { Shopper } from "./shopper";
import type { Locale } from "@/i18n/config";

const level = z.object({ slug: z.string(), name: z.string() });
/** GET /v3/shop/{category}/...: a catalogue tree node (the /shop/... pages). */
export const shopNodeSchema = z.object({
  level: z.enum(["category", "brand", "brandCountry", "subBrand"]),
  levels: z.object({ category: level, brand: level.optional(), brandCountry: level.optional(), subBrand: level.optional() }),
  productCount: z.number(),
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable(), keywords: z.string().nullable(), image: z.string().nullable() }),
  children: z.array(z.object({ slug: z.string(), name: z.string(), count: z.number(), regions: z.array(z.string()).default([]) })),
});
export type ShopNode = z.infer<typeof shopNodeSchema>;

/**
 * A /shop/{category}/... catalogue tree node, or null when the path isn't a real chain (API 404).
 * Cached per (segments, locale) like the navigation data.
 */
export async function getShopNode(segments: string[], locale: Locale, who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 600, expire: 86_400 });
  cacheTag("shop-node");
  try {
    return await apiFetch(`/shop/${segments.map(encodeURIComponent).join("/")}`, shopNodeSchema, { locale, ...who });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
