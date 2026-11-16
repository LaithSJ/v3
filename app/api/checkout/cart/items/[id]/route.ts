import { callSignedIn, guardOrigin, localeOf, readBody } from "@/lib/checkout/route";
import { cartSchema, quantitySchema } from "@/lib/checkout/schemas";
import { reply } from "@/lib/auth/route";

const ID = /^[1-9]\d{0,9}$/;

export async function PUT(request: Request, ctx: RouteContext<"/api/checkout/cart/items/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  const read = await readBody(request, quantitySchema);
  if ("response" in read) return read.response;
  return callSignedIn(request, { method: "PUT", path: `/cart/items/${id}`, out: cartSchema, body: { quantity: read.input.quantity }, locale: read.input.locale });
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/checkout/cart/items/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  const refused = guardOrigin(request);
  if (refused) return refused;
  return callSignedIn(request, { method: "DELETE", path: `/cart/items/${id}`, out: cartSchema, locale: localeOf(request) });
}
