import type { ReactNode } from "react";
import { cacheLife } from "next/cache";
import Announcement from "./Announcement";
import Header from "./Header";
import Footer from "./Footer";
import Overlays from "./Overlays";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Navigation } from "@/lib/api/schemas";

async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/** Header, footer and overlays shared by every page. */
export default async function SiteChrome({ locale, dict, nav, children }: { locale: Locale; dict: Dictionary; nav: Navigation; children: ReactNode }) {
  const year = await currentYear();
  return (
    <>
      <Announcement locale={locale} t={dict.announce} />
      <Header locale={locale} dict={dict} nav={nav} />
      <main id="main" tabIndex={-1}>{children}</main>
      <Footer locale={locale} dict={dict} nav={nav} year={year} />
      <Overlays
        t={{
          a11y: dict.a11y, drawer: dict.drawer, cart: dict.cart, tabbar: dict.tabbar, language: dict.language, account: dict.auth.account,
          header: { topup: dict.header.topup, bestSellers: dict.header.bestSellers, anyAmount: dict.range.crumb }, regions: dict.regions,
        }}
        categories={nav.categories.map((c) => ({ slug: c.slug, name: c.name, brands: c.brands }))}
      />
    </>
  );
}
