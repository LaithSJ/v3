import { z } from "zod";
import { productSchema } from "@/lib/api/schemas";

/** What the API answers for the wishlist, as the browser may see it. Parsing drops every key not listed here. */
export const favoritesSchema = z.object({
  ids: z.array(z.number().int()),
  items: z.array(productSchema),
  count: z.number().int(),
  limit: z.number().int(),
});
export type Favorites = z.infer<typeof favoritesSchema>;

export const favoriteChangeSchema = z.object({
  denominationId: z.number().int(),
  favorite: z.boolean(),
  count: z.number().int(),
});
export type FavoriteChange = z.infer<typeof favoriteChangeSchema>;

/** The API's own code for "the wishlist is full". */
export const WISHLIST_FULL = 30041;
