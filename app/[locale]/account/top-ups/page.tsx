import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import OrdersList from "@/components/direct/OrdersList";
import SignInCard from "@/components/direct/SignInCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadOrders } from "@/lib/topup/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/direct/Direct.module.css";

type Search = Promise<{ page?: string }>;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.direct.list.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** /[locale]/account/top-ups: the customer's direct top-ups. Personal, read per request inside <Suspense>. */
export default async function TopupsPage({ searchParams }: { searchParams: Search }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.direct.list;
  return (
    <div className={s.inShell}>
      <div>
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
          <Icon name="chevron-right" className="i-xs flip" />
          <b aria-current="page">{t.crumb}</b>
        </nav>
        <header className={s.hero}>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
          <div><Link href={routes.direct(locale)} className="btn btn-primary btn-sm">{t.new}</Link></div>
        </header>
        <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 76 }} /><span style={{ height: 76 }} /><span style={{ height: 76 }} /></div>}>
          <Loaded searchParams={searchParams} locale={locale} dict={dict} />
        </Suspense>
      </div>
    </div>
  );
}

async function Loaded({ searchParams, locale, dict }: { searchParams: Search; locale: Locale; dict: Dictionary }) {
  const t = dict.direct.list;
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 1000 ? raw : 1;
  const data = await loadOrders(locale, page);
  if (data.state === "signedOut") return <SignInCard title={t.signedOutTitle} body={t.signedOutBody} label={t.signIn} />;
  if (data.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.topups(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  return <OrdersList page={data.page} locale={locale} t={t} status={dict.direct.order.status} />;
}
