import type { Metadata } from "next";
import { Suspense } from "react";
import AuthPage from "@/components/auth/AuthPage";
import { getDictionary } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.auth.forgot.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <AuthPage initialView="forgot" />
    </Suspense>
  );
}
