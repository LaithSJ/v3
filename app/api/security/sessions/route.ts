import { revokeSessions } from "@/lib/security/route";

/** Sign out of all devices. See lib/security/route.ts. */
export async function POST(request: Request) {
  return revokeSessions(request);
}
