import { proxyPost, reply } from "@/lib/auth/route";
import { loginSchema } from "@/lib/auth/schemas";
import { writeSession } from "@/lib/auth/session";

/**
 * Signs in. The backend's JWT goes into the httpOnly session cookie here and is never sent on to
 * the browser; the browser gets the user's name and email only.
 */
export async function POST(request: Request) {
  return proxyPost(request, loginSchema, "/login", async (up) => {
    const token = typeof up.data.token === "string" ? up.data.token : null;
    const user = up.data.user as { id?: number; name?: string; email?: string; balance?: number } | undefined;
    if (!token || !user?.id) return reply({ ok: false, code: 0, message: null, data: {} }, 502);
    await writeSession(token, Number(up.data.expiresIn) || 0);
    return reply({ ok: true, code: 0, message: null, data: { user: { id: user.id, name: user.name ?? "", email: user.email ?? "", balance: user.balance ?? 0 } } });
  });
}
