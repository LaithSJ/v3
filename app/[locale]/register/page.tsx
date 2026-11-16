import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import RegisterFlow from "@/components/auth/RegisterFlow";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.auth.register.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function RegisterPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <AuthShell mode="register" dict={dict}>
      <Suspense>
        <RegisterFlow locale={locale} t={dict.auth} />
      </Suspense>
    </AuthShell>
  );
}
