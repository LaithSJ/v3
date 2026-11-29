import { callSignedIn, readBody } from "@/lib/checkout/route";
import { stepUpOptionsSchema } from "@/lib/order/schemas";
import { z } from "zod";

/** A passkey challenge limited to this account's own passkeys. */
export async function POST(request: Request) {
  const read = await readBody(request, z.object({ locale: z.enum(["en", "ar"]) }).strict());
  if ("response" in read) return read.response;
  return callSignedIn(request, { method: "POST", path: "/order/stepup/passkey/options", out: stepUpOptionsSchema, locale: read.input.locale });
}
