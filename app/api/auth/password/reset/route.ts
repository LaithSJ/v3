import { proxyPost } from "@/lib/auth/route";
import { resetSchema } from "@/lib/auth/schemas";

export async function POST(request: Request) {
  return proxyPost(request, resetSchema, "/password/reset");
}
