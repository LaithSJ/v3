import { callSignedIn, readBody } from "@/lib/checkout/route";
import { paidSchema, paySchema } from "@/lib/checkout/schemas";
import { reply } from "@/lib/auth/route";

/**
 * Pays the signed-in customer's cart with the chosen method. The cart is the API's own record, never the
 * browser's, and no amount is sent: the API prices the cart again before charging. The answer is where to go
 * next: our order page, or a payment gateway (https only).
 */
export async function POST(request: Request) {
  const read = await readBody(request, paySchema);
  if ("response" in read) return read.response;
  const { locale, methodId, fields } = read.input;
  // slow on purpose: a gateway session or a wallet charge plus the order write
  const res = await callSignedIn(request, { method: "POST", path: "/pay", out: paidSchema, body: { methodId, fields: fields ?? {} }, locale, timeoutMs: 60_000 });
  if (!res.ok) return res;
  const body = (await res.clone().json()) as { data: { orderId: number | null; gatewayUrl: string | null } };
  const { gatewayUrl } = body.data;
  if (gatewayUrl) {
    try {
      if (new URL(gatewayUrl).protocol !== "https:") return reply({ ok: false, code: 0, message: null, data: {} }, 502);
    } catch {
      return reply({ ok: false, code: 0, message: null, data: {} }, 502);
    }
  }
  return res;
}
