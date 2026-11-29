import { handleQuote } from "@/lib/range/route";

/** The exact price of one amount. See lib/range/route.ts. */
export async function GET(request: Request) {
  return handleQuote(request);
}
