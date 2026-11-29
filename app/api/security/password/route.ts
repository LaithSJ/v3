import { changePassword } from "@/lib/security/route";

/** Change the password (signs the other devices out). See lib/security/route.ts. */
export async function POST(request: Request) {
  return changePassword(request);
}
