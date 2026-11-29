import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { readBody } from "@/lib/checkout/route";
import { revalidateAnswerSchema, revalidateSchema } from "@/lib/checkout/schemas";

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

/**
 * The last look before checkout: asks the API whether every line of the signed-in customer's cart can still be bought at
 * the price they saw. Same-origin only, the session comes from the httpOnly cookie, the answer is parsed (unknown keys
 * dropped) and a refusal never carries the API's own text: only a status and a numeric code. Nothing is charged here.
 */
export async function POST(request: Request) {
  const read = await readBody(request, revalidateSchema);
  if ("response" in read) return read.response;
  const token = await readSessionToken();
  if (!token) return fail(401);

  const { locale, items } = read.input;
  const up = await apiCall("/cart/revalidate", { method: "POST", locale, body: { items }, token, visitor: await visitorFor(request.headers), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return fail(401);
  }
  if (!up.ok) {
    const clientError = up.status >= 400 && up.status < 500;
    return reply({ ok: false, code: up.code, message: null, data: up.retryAfter ? { retryAfter: up.retryAfter } : {} }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
  }
  const parsed = revalidateAnswerSchema.safeParse(up.data);
  if (!parsed.success) return fail(502);
  return reply({ ok: true, code: 0, message: null, data: parsed.data });
}
