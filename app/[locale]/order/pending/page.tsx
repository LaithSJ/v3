import { shopper } from "@/lib/api/shopper";
import type { Metadata } from "next";
import { Suspense } from "react";
import OrderPage from "@/components/order/OrderPage";
import Related from "@/components/order/Related";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getHome } from "@/lib/api/catalog";
import { SITE_NAME } from "@/lib/seo";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** An order page is private: not indexed, and the address (which can carry a gateway's return values) is not sent on to other sites. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.order.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };
}

/** Where checkout lands after paying, and where payment gateways send the customer back (`/order/pending?id=…`). */
export default async function OrderPendingPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };
  return (
    <Suspense>
      <OrderPage
        locale={locale}
        t={dict.order}
        homeLabel={dict.meta.homeCrumb}
        redeemFallback={dict.pdp.redeemFallback}
        regions={dict.regions}
        // the best sellers depend on who is asking (prices), so they are fetched inside their own Suspense: the order page itself does not wait for them
        related={
          <Suspense fallback={null}>
            <BestSellers locale={locale} t={dict.order.related} labels={labels} />
          </Suspense>
        }
      />
    </Suspense>
  );
}

async function BestSellers({ locale, t, labels }: { locale: Locale; t: Dictionary["order"]["related"]; labels: ProductLabels }) {
  const home = await getHome(await shopper());
  return <Related products={home.bestSellers.tabs[0]?.products ?? []} locale={locale} t={t} labels={labels} />;
}
