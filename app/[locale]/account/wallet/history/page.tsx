import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import FundHistory from "@/components/wallet/FundHistory";
import SignInCard from "@/components/direct/SignInCard";
import Icon from "@/components/ui/Icon";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadFundHistory } from "@/lib/wallet/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/wallet/Fund.module.css";

type Search = Promise<{ page?: string }>;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.wallet.fund.history.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** /[locale]/account/wallet/history: the customer's fund requests. Personal, read per request inside <Suspense>. */
export default async function FundHistoryPage({ searchParams }: { searchParams: Search }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <div className={s.page}>
      <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 80 }} /><span style={{ height: 320 }} /></div>}>
        <Loaded searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Loaded({ searchParams, locale, dict }: { searchParams: Search; locale: Locale; dict: Dictionary }) {
  const t = dict.wallet.fund;
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 1000 ? raw : 1;
  const data = await loadFundHistory(locale, page);
  if (data.state === "signedOut") return <SignInCard title={t.signedOut.title} body={t.signedOut.body} label={t.signedOut.signIn} />;
  if (data.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.walletHistory(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  return <FundHistory locale={locale} t={t} homeLabel={dict.meta.homeCrumb} initial={data.page} />;
}
