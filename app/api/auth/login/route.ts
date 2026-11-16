import { proxyPost, startSession } from "@/lib/auth/route";
import { loginSchema } from "@/lib/auth/schemas";

/** Signs in with email and password: see `startSession` for what reaches the browser. */
export async function POST(request: Request) {
  return proxyPost(request, loginSchema, "/login", (up) => startSession(up));
}
