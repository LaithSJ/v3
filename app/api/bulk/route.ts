import { proxyForm } from "@/lib/forms/route";

/** Bulk order request: validated here, then handed to the API's /bulk, which queues the existing contact-form mail. */
export async function POST(request: Request) {
  return proxyForm(request, "/bulk");
}
