import { startIdentity } from "@/lib/security/route";

/** Start or resume the identity check. See lib/security/route.ts. */
export async function POST(request: Request) {
  return startIdentity(request);
}
