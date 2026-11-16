import { callSignedIn, readBody } from "@/lib/checkout/route";
import { localeBody, settingsSchema } from "@/lib/checkout/schemas";
import { reply } from "@/lib/auth/route";

/** One method's widgets (fields, info) and the order summary with that method's fees. */
export async function POST(request: Request, ctx: RouteContext<"/api/checkout/methods/[id]/settings">) {
  const { id } = await ctx.params;
  if (!/^[1-9]\d{0,5}$/.test(id)) return reply({ ok: false, code: 0, message: null, data: {} }, 404);
  const read = await readBody(request, localeBody);
  if ("response" in read) return read.response;
  return callSignedIn(request, { method: "POST", path: `/pay/methods/${id}/settings`, out: settingsSchema, body: {}, locale: read.input.locale });
}
