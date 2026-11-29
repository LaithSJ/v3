import { callSignedIn, readBody } from "@/lib/checkout/route";
import { stepUpFreshSchema, stepUpPasskeyBody } from "@/lib/order/schemas";

/** The passkey's signed answer; on success the order codes unlock for ten minutes on this sign-in. */
export async function POST(request: Request) {
  const read = await readBody(request, stepUpPasskeyBody);
  if ("response" in read) return read.response;
  const { locale, ...body } = read.input;
  return callSignedIn(request, { method: "POST", path: "/order/stepup/passkey", out: stepUpFreshSchema, body, locale });
}
