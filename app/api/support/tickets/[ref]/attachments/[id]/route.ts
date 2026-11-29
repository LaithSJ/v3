import { attachmentHandler } from "@/lib/support/route";

export async function GET(request: Request, ctx: { params: Promise<{ ref: string; id: string }> }) {
  const { ref, id } = await ctx.params;
  return attachmentHandler(request, ref, id);
}
