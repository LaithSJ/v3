import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import OrdersSplit from "@/components/account/OrdersSplit";
import SignInCard from "@/components/direct/SignInCard";
import Icon from "@/components/ui/Icon";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { ordersQueryString, parseOrdersQuery } from "@/lib/account/orders";
import { loadAccountOrders } from "@/lib/account/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/account/Orders.module.css";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Orders belong to an account: not for search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.account.orders.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false, nocache: true } };
}

/**
 * /[locale]/account/orders: everything the customer bought (gift cards, open-amount codes, direct top-ups) as a list with the selected
 * order beside it. The static frame is the same for everyone; the first page of orders is read per request for the signed-in
 * customer inside <Suspense>, never cached across users.
 */
export default async function OrdersPage({ searchParams }: { searchParams: Search }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.account.orders;
  return (
    <div className={s.page}>
      <header className={s.head}>
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
          <Icon name="chevron-right" className={`i-xs ${s.flip}`} />
          <b aria-current="page">{t.crumb}</b>
        </nav>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </header>
      <Suspense fallback={<div className={s.skel} aria-busy="true" aria-label={t.list.loading}><span style={{ height: 40 }} /><span style={{ height: 420 }} /></div>}>
        <Loaded searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Loaded({ searchParams, locale, dict }: { searchParams: Search; locale: Locale; dict: Dictionary }) {
  const t = dict.account.orders;
  const query = parseOrdersQuery(await searchParams);
  const data = await loadAccountOrders(locale, query);
  if (data.state === "signedOut") return <SignInCard title={t.signedOut.title} body={t.signedOut.body} label={t.signedOut.signIn} />;
  if (data.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.error.title}</b>
        <Link href={routes.orders(locale)} className="btn btn-ghost btn-sm">{t.error.retry}</Link>
      </div>
    );
  }
  return <OrdersSplit locale={locale} t={t} initial={data.page} initialQs={ordersQueryString(query)} />;
}
