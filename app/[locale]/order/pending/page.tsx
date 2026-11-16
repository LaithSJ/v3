import type { Metadata } from "next";
import { Suspense } from "react";
import OrderPending from "@/components/checkout/OrderPending";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.checkout.pending.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** Placeholder: the order pages (status polling, codes) are the next task. Checkout lands here after paying. */
export default async function OrderPendingPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <Suspense>
      <OrderPending locale={locale} t={dict.checkout.pending} />
    </Suspense>
  );
}
