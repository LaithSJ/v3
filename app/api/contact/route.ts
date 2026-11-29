import { proxyForm } from "@/lib/forms/route";

/** Contact form: validated here, then handed to the API's /contact, which queues the existing contact-form mail. */
export async function POST(request: Request) {
  return proxyForm(request, "/contact");
}
