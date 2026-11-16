import { callSignedIn, localeOf, readBody } from "@/lib/checkout/route";
import { cartSchema, cartSyncSchema } from "@/lib/checkout/schemas";

/** The signed-in customer's server cart, priced by the API. */
export async function GET(request: Request) {
  return callSignedIn(request, { method: "GET", path: "/cart", out: cartSchema, locale: localeOf(request) });
}

/** Hands the browser's cart to the API: merged after sign-in, or (replace) mirrored when the customer changes it. */
export async function POST(request: Request) {
  const read = await readBody(request, cartSyncSchema);
  if ("response" in read) return read.response;
  const { locale, ...body } = read.input;
  return callSignedIn(request, { method: "POST", path: "/cart/merge", out: cartSchema, body, locale });
}
