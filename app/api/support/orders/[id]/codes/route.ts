import { codesHandler } from "@/lib/support/route";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return codesHandler(request, (await ctx.params).id);
}
