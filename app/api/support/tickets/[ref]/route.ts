import { showHandler } from "@/lib/support/route";

export async function GET(request: Request, ctx: { params: Promise<{ ref: string }> }) {
  return showHandler(request, (await ctx.params).ref);
}
