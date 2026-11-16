import { callSignedIn, readBody } from "@/lib/checkout/route";
import { revealBodySchema, revealedSchema } from "@/lib/order/schemas";

/**
 * The only route that sends code values to the browser. Same-origin JSON POST only (readBody checks the
 * origin), signed-in customers only, and the API wants the one-time token it handed out with the counts,
 * so a stolen session cookie or a cross-site request cannot read codes.
 */
export async function POST(request: Request) {
  const read = await readBody(request, revealBodySchema);
  if ("response" in read) return read.response;
  const { locale, ...body } = read.input;
  return callSignedIn(request, { method: "POST", path: "/order/codes/reveal", out: revealedSchema, body, locale });
}
