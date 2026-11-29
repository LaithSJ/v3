import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { securitySchema } from "@/lib/security/schemas";

/** The signed-in customer's security state, re-read by the page after a change (so a success message survives). Personal: never cached. */
export async function GET(request: Request) {
  return callSignedIn(request, { method: "GET", path: "/security", out: securitySchema, locale: localeOf(request), timeoutMs: 15_000 });
}
