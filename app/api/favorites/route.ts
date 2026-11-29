import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { favoritesSchema } from "@/lib/favorites/schemas";

/** The signed-in customer's wishlist (ids to mark hearts with, and the priced products for the wishlist page). */
export async function GET(request: Request) {
  return callSignedIn(request, { method: "GET", path: "/favorites", out: favoritesSchema, locale: localeOf(request) });
}
