import type { Metadata } from "next";
import { Suspense } from "react";
import OrderPage from "@/components/order/OrderPage";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** An order page is private: not indexed, and the address (which can carry a gateway's return values) is not sent on to other sites. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.order.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };
}

/** Where checkout lands after paying, and where payment gateways send the customer back (`/order/pending?id=…`). */
export default async function OrderPendingPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <Suspense>
      <OrderPage locale={locale} t={dict.order} homeLabel={dict.meta.homeCrumb} />
    </Suspense>
  );
}
