import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { accountOrdersSchema, ordersQueryString, parseOrdersQuery } from "@/lib/account/orders";

/** The signed-in customer's orders (filters and paging for the "My orders" page). Only checked values are forwarded. */
export async function GET(request: Request) {
  const query = parseOrdersQuery(new URL(request.url).searchParams);
  const qs = ordersQueryString(query);
  return callSignedIn(request, { method: "GET", path: `/orders${qs ? `?${qs}` : ""}`, out: accountOrdersSchema, locale: localeOf(request), timeoutMs: 15_000 });
}
