import { handlePlace } from "@/lib/topup/route";

/** Places a direct top-up. See lib/topup/route.ts. */
export async function POST(request: Request) {
  return handlePlace(request);
}
