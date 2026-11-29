import type { Metadata } from "next";
import Wishlist from "@/components/wishlist/Wishlist";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME } from "@/lib/seo";

/** A wishlist belongs to an account: not for search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.wishlist.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

export default async function FavoritesPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };
  return <Wishlist locale={locale} t={dict.wishlist} homeLabel={dict.meta.homeCrumb} labels={labels} />;
}
