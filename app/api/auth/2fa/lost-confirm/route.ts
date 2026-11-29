import { twoFactor } from "@/lib/auth/twofactor-route";
import { twoFactorPinSchema } from "@/lib/auth/schemas";

/** Second step of a sign-in (authenticator app). See lib/auth/twofactor-route.ts. */
export async function POST(request: Request) {
  return twoFactor(request, "lost-confirm", twoFactorPinSchema);
}
