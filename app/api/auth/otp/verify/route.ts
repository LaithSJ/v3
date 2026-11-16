import { proxyPost } from "@/lib/auth/route";
import { otpVerifySchema } from "@/lib/auth/schemas";

export async function POST(request: Request) {
  return proxyPost(request, otpVerifySchema, "/otp/verify");
}
