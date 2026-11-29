import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { fundRequestsSchema } from "@/lib/wallet/schemas";

/** One page of the customer's fund history. Only a plain page number is forwarded. */
export async function GET(request: Request) {
  const page = new URL(request.url).searchParams.get("page") ?? "1";
  const n = /^\d{1,5}$/.test(page) ? Number(page) : 1;
  return callSignedIn(request, { method: "GET", path: `/wallet/fund-requests?page=${Math.max(1, n)}`, out: fundRequestsSchema, locale: localeOf(request) });
}
