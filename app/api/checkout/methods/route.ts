import { callSignedIn, readBody } from "@/lib/checkout/route";
import { localeBody, methodsSchema } from "@/lib/checkout/schemas";

/** Every payment method (active and not), each with the reason it is off. */
export async function POST(request: Request) {
  const read = await readBody(request, localeBody);
  if ("response" in read) return read.response;
  return callSignedIn(request, { method: "POST", path: "/pay/methods", out: methodsSchema, body: {}, locale: read.input.locale });
}
