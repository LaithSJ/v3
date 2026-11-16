import { proxyPost } from "@/lib/auth/route";
import { otpResendSchema } from "@/lib/auth/schemas";

export async function POST(request: Request) {
  return proxyPost(request, otpResendSchema, "/otp/resend");
}
