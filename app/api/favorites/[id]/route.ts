import { callSignedIn, guardOrigin, localeOf } from "@/lib/checkout/route";
import { favoriteChangeSchema } from "@/lib/favorites/schemas";
import { reply } from "@/lib/auth/route";

const ID = /^[1-9]\d{0,9}$/;

/** Saves a product to the wishlist (idempotent). The browser sends nothing but the id in the address. */
export async function PUT(request: Request, ctx: RouteContext<"/api/favorites/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  const refused = guardOrigin(request);
  if (refused) return refused;
  return callSignedIn(request, { method: "PUT", path: `/favorites/${id}`, out: favoriteChangeSchema, locale: localeOf(request) });
}

/** Removes a product from the wishlist (idempotent). */
export async function DELETE(request: Request, ctx: RouteContext<"/api/favorites/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  const refused = guardOrigin(request);
  if (refused) return refused;
  return callSignedIn(request, { method: "DELETE", path: `/favorites/${id}`, out: favoriteChangeSchema, locale: localeOf(request) });
}
