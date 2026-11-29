import { callSignedIn, readBody } from "@/lib/checkout/route";
import { stepUpFreshSchema, stepUpTotpBody } from "@/lib/order/schemas";

/** Proof with an authenticator code (or a recovery code) that unlocks the order codes for ten minutes on this sign-in. */
export async function POST(request: Request) {
  const read = await readBody(request, stepUpTotpBody);
  if ("response" in read) return read.response;
  const { locale, ...body } = read.input;
  return callSignedIn(request, { method: "POST", path: "/order/stepup/totp", out: stepUpFreshSchema, body, locale });
}
