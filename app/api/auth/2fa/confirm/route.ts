import { twoFactor } from "@/lib/auth/twofactor-route";
import { twoFactorConfirmSchema } from "@/lib/auth/schemas";

/** Second step of a sign-in (authenticator app). See lib/auth/twofactor-route.ts. */
export async function POST(request: Request) {
  return twoFactor(request, "confirm", twoFactorConfirmSchema);
}
