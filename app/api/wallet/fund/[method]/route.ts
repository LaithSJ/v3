import { handleFund } from "@/lib/wallet/fund-route";

/** Funds the wallet by one method. See lib/wallet/fund-route.ts. */
export async function POST(request: Request, ctx: { params: Promise<{ method: string }> }) {
  return handleFund(request, (await ctx.params).method);
}
