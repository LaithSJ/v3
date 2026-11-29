import { passkeyAdd } from "@/lib/security/route";

/** Finish adding a passkey. See lib/security/route.ts. */
export async function POST(request: Request) {
  return passkeyAdd(request);
}
