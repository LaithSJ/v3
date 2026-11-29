import type { Metadata } from "next";
import { getDictionary } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";
import NotFound from "../not-found";

/**
 * The HTML of the 404 page. Not reachable by visitors: proxy.ts only serves it to itself (secret header) and sends it out with a real 404 status;
 * asked directly, this address is a 404 like any other unknown one. It exists because notFound() inside a Cache Components route cannot set the
 * status (the shell has already gone out) and renders as a client-only error shell, with no title or h1 for a crawler to read.
 */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.errors.notFoundTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default NotFound;
