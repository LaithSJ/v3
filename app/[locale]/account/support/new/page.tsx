import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import NewTicket from "@/components/support/NewTicket";
import SignInCard from "@/components/direct/SignInCard";
import Icon from "@/components/ui/Icon";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadNewTicket } from "@/lib/support/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/support/Support.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.support.form.title} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/** /[locale]/account/support/new: open a ticket. Personal (the order picker), read per request inside <Suspense>. */
export default async function NewTicketPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <div className={s.page}>
      <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 60 }} /><span style={{ height: 90 }} /><span style={{ height: 90 }} /></div>}>
        <Loaded locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Loaded({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.support;
  const data = await loadNewTicket(locale);
  if (data.state === "signedOut") return <SignInCard title={t.signedOut.title} body={t.signedOut.body} label={t.signedOut.signIn} />;
  if (data.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.supportNew(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  return <NewTicket locale={locale} t={t} orders={data.orders} />;
}
