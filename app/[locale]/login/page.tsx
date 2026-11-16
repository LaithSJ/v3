import type { Metadata } from "next";
import { Suspense } from "react";
import AuthPage from "@/components/auth/AuthPage";
import { getDictionary } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** Account pages are for visitors, not search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.auth.login.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default function LoginPage() {
  return (
    <Suspense>
      <AuthPage initialView="login" />
    </Suspense>
  );
}
