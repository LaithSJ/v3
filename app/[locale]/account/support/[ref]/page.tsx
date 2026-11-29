import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import TicketThread from "@/components/support/TicketThread";
import SignInCard from "@/components/direct/SignInCard";
import Icon from "@/components/ui/Icon";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadTicket } from "@/lib/support/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/support/Support.module.css";

type Props = { params: Promise<{ ref: string }>; searchParams: Promise<{ sent?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.support.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** /[locale]/account/support/{reference}: one conversation. A reference that is not the customer's own is a plain 404. */
export default async function TicketPage({ params, searchParams }: Props) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <div className={s.page}>
      <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 60 }} /><span style={{ height: 90 }} /><span style={{ height: 90 }} /></div>}>
        <Loaded params={params} searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Loaded({ params, searchParams, locale, dict }: Props & { locale: Locale; dict: Dictionary }) {
  const t = dict.support;
  const [{ ref }, sp] = await Promise.all([params, searchParams]);
  const data = await loadTicket(locale, ref);
  if (data.state === "notFound") notFound();
  if (data.state === "signedOut") return <SignInCard title={t.signedOut.title} body={t.signedOut.body} label={t.signedOut.signIn} />;
  if (data.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.supportTicket(locale, ref)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  return <TicketThread locale={locale} t={t} initial={data.ticket} justSent={sp.sent === "1"} homeLabel={dict.meta.homeCrumb} />;
}
