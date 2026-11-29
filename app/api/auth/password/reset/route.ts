import { proxyPost } from "@/lib/auth/route";
import { resetSchema } from "@/lib/auth/schemas";
import { clearSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  // A reset signs the account out of every device on the API side, so this browser's cookie holds a token that is now refused:
  // drop it, and the visitor signs in again with the new password.
  return proxyPost(request, resetSchema, "/password/reset", async () => {
    await clearSession();
  });
}
