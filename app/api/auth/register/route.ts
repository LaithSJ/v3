import { proxyPost } from "@/lib/auth/route";
import { registerSchema } from "@/lib/auth/schemas";

/** Creates an unverified account and emails a code. No session is started until the email is verified and the visitor signs in. */
export async function POST(request: Request) {
  return proxyPost(request, registerSchema, "/register");
}
