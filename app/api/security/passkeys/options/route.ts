import { passkeyOptions } from "@/lib/security/route";

/** Start adding a passkey. See lib/security/route.ts. */
export async function POST(request: Request) {
  return passkeyOptions(request);
}
