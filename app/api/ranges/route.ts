import { handlePlace } from "@/lib/range/route";

/** Places an open-amount order. See lib/range/route.ts. */
export async function POST(request: Request) {
  return handlePlace(request);
}
