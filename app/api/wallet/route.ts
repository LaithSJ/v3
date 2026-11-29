import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { summarySchema } from "@/lib/wallet/schemas";

/** The signed-in customer's wallet: balance and the requests still waiting for a decision. Never cached. */
export async function GET(request: Request) {
  return callSignedIn(request, { method: "GET", path: "/wallet", out: summarySchema, locale: localeOf(request) });
}
