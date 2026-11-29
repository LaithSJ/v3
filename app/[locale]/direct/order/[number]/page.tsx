import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import OrderView from "@/components/direct/OrderView";
import SignInCard from "@/components/direct/SignInCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadOrder } from "@/lib/topup/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/direct/Direct.module.css";

type Params = Promise<{ locale: string; number: string }>;

/** An order belongs to an account: not for search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.direct.order.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** /[locale]/direct/order/[number]: where a top-up lands after "Confirm and pay"; it watches the order until it is delivered. */
export default async function DirectOrderPage({ params }: { params: Params }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <div className={s.page}>
      <div className="container" style={{ maxWidth: 820 }}>
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
          <Icon name="chevron-right" className="i-xs flip" />
          <Link href={routes.topups(locale)}>{dict.direct.list.crumb}</Link>
          <Icon name="chevron-right" className="i-xs flip" />
          <b aria-current="page">{dict.direct.order.crumbOrder}</b>
        </nav>
        <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 200 }} /><span style={{ height: 240 }} /></div>}>
          <Loaded params={params} locale={locale} dict={dict} />
        </Suspense>
      </div>
    </div>
  );
}

async function Loaded({ params, locale, dict }: { params: Params; locale: Locale; dict: Dictionary }) {
  const { number } = await params;
  const t = dict.direct.order;
  const data = await loadOrder(locale, number);
  if (data.state === "signedOut") return <SignInCard title={t.signedOutTitle} body={t.signedOutBody} label={t.signIn} />;
  if (data.state === "missing" || data.state === "error") {
    const missing = data.state === "missing";
    return (
      <div className={s.empty} role={missing ? undefined : "alert"}>
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{missing ? t.missingTitle : t.loadError}</b>
        {missing ? <p>{t.missingBody}</p> : null}
        <Link href={missing ? routes.topups(locale) : routes.directOrder(locale, number)} className="btn btn-ghost btn-sm">{missing ? t.all : t.retry}</Link>
      </div>
    );
  }
  return <OrderView initial={data.order} locale={locale} t={t} supportHref={routes.contact(locale)} />;
}
