import { proxyPost } from "@/lib/auth/route";
import { resetPinSchema } from "@/lib/auth/schemas";

export async function POST(request: Request) {
  return proxyPost(request, resetPinSchema, "/password/verify");
}
