import { proxyPost, startSession } from "@/lib/auth/route";
import { passkeyLoginSchema } from "@/lib/auth/schemas";

/** Step 2: the authenticator's signed answer. The session starts exactly like a password sign-in. */
export async function POST(request: Request) {
  return proxyPost(request, passkeyLoginSchema, "/passkey/login", (up) => startSession(up));
}
