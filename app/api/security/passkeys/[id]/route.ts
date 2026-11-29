import { passkeyRemove, passkeyRename } from "@/lib/security/route";

/** Rename (PATCH) or remove (DELETE) one of the signed-in customer's passkeys. See lib/security/route.ts. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return passkeyRename(request, (await ctx.params).id);
}
export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return passkeyRemove(request, (await ctx.params).id);
}
