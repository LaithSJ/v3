import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import Security from "@/components/security/Security";
import SignInCard from "@/components/direct/SignInCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadSecurity } from "@/lib/security/server";
import { SITE_NAME } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/security/Security.module.css";

/** Security settings belong to an account: never for search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.security.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false, nocache: true } };
}

/** /[locale]/account/security. The frame is static; the customer's state is read per request inside <Suspense>, never cached across users. */
export default async function SecurityPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.security;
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
      <Suspense fallback={<div className={s.skel} aria-busy="true" aria-hidden="true"><span style={{ height: 220 }} /><span style={{ height: 320 }} /></div>}>
        <Loaded locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Loaded({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.security;
  const r = await loadSecurity(locale);
  if (r.state === "signedOut") return <SignInCard title={t.signedOutTitle} body={t.signedOutBody} label={t.signIn} />;
  if (r.state === "error") {
    return (
      <div className={s.empty} role="alert">
        <b>{t.loadError}</b>
        <Link href={routes.security(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  return <Security data={r.data} locale={locale} t={t} auth={dict.auth} passwordFresh={r.passwordFresh} />;
}
