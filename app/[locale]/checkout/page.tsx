import type { Metadata } from "next";
import Checkout from "@/components/checkout/Checkout";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** Checkout is for customers, not search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.checkout.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function CheckoutPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <Checkout
      locale={locale}
      labels={{
        t: dict.checkout,
        regions: dict.regions,
        currency: dict.currency,
        trust: dict.trust,
        a11y: { home: dict.a11y.home, increase: dict.a11y.increase, decrease: dict.a11y.decrease },
      }}
    />
  );
}
