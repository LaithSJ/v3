import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { codesInfoSchema } from "@/lib/order/schemas";
import { reply } from "@/lib/auth/route";

/** How many codes of the order are ready, plus a one-time token for the reveal call. Never a code value. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^\d{1,12}$/.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  return callSignedIn(request, { method: "GET", path: `/order/codes/info?id=${id}`, out: codesInfoSchema, locale: localeOf(request) });
}
