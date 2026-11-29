import { proxyForm } from "@/lib/forms/route";

/** API documentation request: validated here, then handed to the API's /documentation-request, which queues the existing contact-form mail. */
export async function POST(request: Request) {
  return proxyForm(request, "/documentation-request");
}
