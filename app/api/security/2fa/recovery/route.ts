import { twoFactorRecovery } from "@/lib/security/route";

/** Authenticator app (Security page). See lib/security/route.ts. */
export async function POST(request: Request) {
  return twoFactorRecovery(request);
}
