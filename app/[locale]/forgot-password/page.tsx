import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import ForgotFlow from "@/components/auth/ForgotFlow";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getAuthConfig } from "@/lib/auth/config";
import { SITE_NAME } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.auth.forgot.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function ForgotPasswordPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const config = await getAuthConfig(locale);
  return (
    <AuthShell mode="forgot" dict={dict}>
      <Suspense>
        <ForgotFlow locale={locale} t={dict.auth} extraSecret={config.passwordResetExtraSecret} />
      </Suspense>
    </AuthShell>
  );
}
