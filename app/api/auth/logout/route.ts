import { guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { localeOnly } from "@/lib/auth/schemas";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { authCall, visitorFor } from "@/lib/auth/upstream";

/** Ends the session: the backend revokes the token, and the cookie is cleared whatever the backend says. */
export async function POST(request: Request) {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded.response;
  const parsed = localeOnly.safeParse(guarded.json);
  const token = await readSessionToken();
  if (token) await authCall("/logout", { locale: parsed.success ? parsed.data.locale : "en", token, visitor: await visitorFor(request.headers) });
  await clearSession();
  return reply({ ok: true, code: 0, message: null, data: {} });
}
