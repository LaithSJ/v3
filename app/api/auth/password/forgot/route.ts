import { proxyPost } from "@/lib/auth/route";
import { forgotSchema } from "@/lib/auth/schemas";

export async function POST(request: Request) {
  return proxyPost(request, forgotSchema, "/password/forgot");
}
