import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { orderInfoSchema } from "@/lib/order/schemas";
import { reply } from "@/lib/auth/route";

/**
 * The status of one of the signed-in customer's orders. The order is named by `id` or, when a payment
 * gateway sends the customer back, by `transactionId` plus `paymentMethodId` / `resourcePath`. Only those
 * values are forwarded (checked here and again by the API); the API answers 404 for anyone else's order.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const id = q.get("id");
  const tx = q.get("transactionId");
  const method = q.get("paymentMethodId");
  const resource = q.get("resourcePath");
  const out = new URLSearchParams();
  if (id && /^\d{1,12}$/.test(id)) out.set("id", id);
  else if (tx && /^[A-Za-z0-9_-]{1,100}$/.test(tx)) {
    out.set("transactionId", tx);
    if (resource && resource.length <= 500) out.set("resourcePath", resource);
    else if (method && /^\d{1,4}$/.test(method)) out.set("paymentMethodId", method);
    else return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  } else return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  return callSignedIn(request, { method: "GET", path: `/order/info?${out}`, out: orderInfoSchema, locale: localeOf(request) });
}
