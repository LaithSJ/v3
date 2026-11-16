import { proxyPost, reply } from "@/lib/auth/route";
import { passkeyOptionsSchema } from "@/lib/auth/schemas";

/** Step 1 of a passkey sign-in: a challenge for the browser's WebAuthn call (public data, safe to hand on). */
export async function POST(request: Request) {
  return proxyPost(request, passkeyOptionsSchema, "/passkey/options", async (up) => {
    const { options, challenge_id: challengeId } = up.data as { options?: unknown; challenge_id?: unknown };
    if (!options || typeof options !== "object" || typeof challengeId !== "string") return reply({ ok: false, code: 0, message: null, data: {} }, 502);
    return reply({ ok: true, code: 0, message: null, data: { options, challenge_id: challengeId } });
  });
}
