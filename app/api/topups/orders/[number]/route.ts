import { handleOrder } from "@/lib/topup/route";

/** One top-up's status for its owner. See lib/topup/route.ts. */
export async function GET(request: Request, ctx: { params: Promise<{ number: string }> }) {
  return handleOrder(request, (await ctx.params).number);
}
