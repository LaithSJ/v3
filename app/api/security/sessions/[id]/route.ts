import { sessionRemove } from "@/lib/security/route";

/** Sign one other device out. See lib/security/route.ts. */
export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return sessionRemove(request, (await ctx.params).id);
}
