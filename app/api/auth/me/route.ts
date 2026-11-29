import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { authCall, visitorFor } from "@/lib/auth/upstream";

/** Who is signed in, for the header. A token the backend no longer accepts (expired, revoked, password changed) is dropped. */
export async function GET(request: Request) {
  const token = await readSessionToken();
  if (!token) return reply({ ok: false, code: 0, message: null, data: {} }, 401);
  const up = await authCall("/me", { method: "GET", locale: "en", token, visitor: await visitorFor(request.headers) });
  if (up.status === 401 || up.status === 403 || up.status === 430) {
    await clearSession();
    return reply({ ok: false, code: 0, message: null, data: {} }, 401);
  }
  if (!up.ok) return reply({ ok: false, code: 0, message: null, data: {} }, 502);
  const { id, name, email, balance } = up.data as { id?: number; name?: string; email?: string; balance?: number };
  return reply({ ok: true, code: 0, message: null, data: { user: { id, name, email, balance } } });
}
