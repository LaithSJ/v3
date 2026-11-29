import type { Metadata } from "next";
import CheckoutReview from "@/components/checkout/CheckoutReview";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** The step before checkout: never indexed, nothing personal is read on the server. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.checkoutReview.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function CheckoutReviewPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return <CheckoutReview locale={locale} t={dict.checkoutReview} />;
}
