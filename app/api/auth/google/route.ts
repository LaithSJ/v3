import { proxyPost, startSession } from "@/lib/auth/route";
import { googleSchema } from "@/lib/auth/schemas";

/** Sign in or sign up with Google: the popup's one-time code goes to the backend, which talks to Google. */
export async function POST(request: Request) {
  return proxyPost(request, googleSchema, "/google", (up) => startSession(up));
}
