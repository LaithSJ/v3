import Link from "next/link";
import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";
import ContactForm, { type FormKind } from "./ContactForm";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { routes } from "@/lib/routes";
import { SITE_URL, jsonLd, organizationLd } from "@/lib/seo";
import f from "./Forms.module.css";

/** Frame shared by the contact, bulk-order and API pages: breadcrumb (with its structured data), then the page's own sections. */
export async function FormPageFrame({ path, name, extraLd, children }: { path: string; name: string; extraLd?: Record<string, unknown>; children: ReactNode }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const crumbs = [
    { name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
    { name, item: `${SITE_URL}/${locale}${path}` },
  ];
  const ld = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })) },
    organizationLd(), // the current site emits Organization on these pages too
    ...(extraLd ? [{ "@context": "https://schema.org", ...extraLd, name, url: `${SITE_URL}/${locale}${path}` }] : []),
  ];
  return (
    <div className={`container ${f.wrap}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className={f.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{name}</b>
      </nav>
      {children}
    </div>
  );
}

export function Hero({ kicker, title, sub, actions }: { kicker: string; title: string; sub: string; actions: { href: string; label: string; ghost?: boolean }[] }) {
  return (
    <header className={f.hero}>
      <span className={f.kicker}>{kicker}</span>
      <h1>{title}</h1>
      <p>{sub}</p>
      <div className={f.actions}>
        {actions.map((a) => (
          <a key={a.href} href={a.href} className={`btn ${a.ghost ? "btn-ghost" : "btn-primary"}`}>{a.label}</a>
        ))}
      </div>
    </header>
  );
}

export function SectionHead({ id, title, sub }: { id?: string; title: string; sub?: string }) {
  return (
    <div className={f.head}>
      <h2 id={id}>{title}</h2>
      {sub ? <p>{sub}</p> : null}
    </div>
  );
}

export function IconCard({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <li className={f.card}>
      <span className={f.ic}><Icon name={icon} /></span>
      <h3>{title}</h3>
      {children}
    </li>
  );
}

export function Steps({ id, items, icons }: { id?: string; items: readonly string[]; icons?: readonly IconName[] }) {
  return (
    <ol className={f.steps} id={id}>
      {items.map((label, i) => (
        <li key={label} className={f.step}>
          {icons?.[i] ? <span className={f.ic}><Icon name={icons[i]} /></span> : null}
          <p>{label}</p>
        </li>
      ))}
    </ol>
  );
}

/** The card with the form. `id` is the anchor the hero buttons point at. */
export async function FormCard({ kind, title, sub, labels }: { kind: FormKind; title: string; sub: string; labels: { emailLabel: string; subjectPlaceholder: string; messageLabel: string; messagePlaceholder: string } }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <section className={f.formSec} id="form" aria-labelledby="form-title">
      <div className={f.formCard}>
        <h2 id="form-title">{title}</h2>
        <p className={f.formSub}>{sub}</p>
        <ContactForm kind={kind} locale={locale} t={dict.forms.form} labels={labels} auth={dict.auth} />
      </div>
    </section>
  );
}
