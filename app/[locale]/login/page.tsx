import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import LoginForm from "@/components/auth/LoginForm";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** Account pages are for visitors, not search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.auth.login.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function LoginPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <AuthShell mode="login" dict={dict}>
      <Suspense>
        <LoginForm locale={locale} t={dict.auth} />
      </Suspense>
    </AuthShell>
  );
}
