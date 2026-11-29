import { replyHandler } from "@/lib/support/route";

export async function POST(request: Request, ctx: { params: Promise<{ ref: string }> }) {
  return replyHandler(request, (await ctx.params).ref);
}
