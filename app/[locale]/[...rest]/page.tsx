import type { Metadata } from "next";
import { notFound } from "next/navigation";

/**
 * Any URL under /en or /ar that no page claims. Without this Next answers with its bare default 404 (no header, no footer);
 * throwing notFound() from here renders app/[locale]/not-found.tsx inside the site layout, with a real 404 status.
 * More specific routes always win over this catch-all.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Unmatched() {
  notFound();
}
