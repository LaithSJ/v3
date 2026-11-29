import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import ContactForm from "@/components/forms/ContactForm";
import c from "@/components/forms/Contact.module.css";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { CHANNELS } from "@/lib/contact-channels";
import { formPageMetadata } from "@/lib/forms/metadata";
import { routes } from "@/lib/routes";
import { SUPPORT_EMAIL, SITE_URL, jsonLd, organizationLd } from "@/lib/seo";

const PATH = "/contact-us";

export const generateMetadata = (): Promise<Metadata> => formPageMetadata("contact", PATH);

/** Contact page: hero, the direct channels, and a message form (same fields as the current site). */
export default async function ContactPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.forms.contact;
  const name = dict.footer.contact;
  const url = `${SITE_URL}/${locale}${PATH}`;
  const ld = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` }, { name, item: url }].map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, item: x.item })) },
    { "@context": "https://schema.org", "@type": "ContactPage", name, url },
    organizationLd(),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className={c.hero}>
        <div className="container">
          <nav className={c.crumbs} aria-label="Breadcrumb">
            <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
            <Icon name="chevron-right" className="i-xs flip" />
            <b>{name}</b>
          </nav>
          <div className={c.intro}>
            <span className={c.kicker}>{t.kicker}</span>
            <h1>{t.title}</h1>
            <p>{t.sub}</p>
          </div>
        </div>
      </header>

      <div className={`container ${c.main}`}>
        <div className={c.layout}>
          <aside className={c.panel} aria-labelledby="direct-title">
            <h2 id="direct-title">{t.directTitle}</h2>
            <p className={c.sub}>{t.directSub}</p>
            <ul className={c.rows}>
              <li className={c.row}>
                <span className={c.ic}><Icon name="mail" /></span>
                <div>
                  <small>{t.emailTitle}</small>
                  <a href={`mailto:${SUPPORT_EMAIL}`}><span className={c.ltr}>{SUPPORT_EMAIL}</span></a>
                </div>
              </li>
              <li className={c.row}>
                <span className={c.ic}><Icon name="message" /></span>
                <div>
                  <small>{t.whatsappTitle}</small>
                  <a href={CHANNELS.whatsapp.href} target="_blank" rel="noopener noreferrer"><span className={c.ltr}>{CHANNELS.whatsapp.label}</span></a>
                </div>
              </li>
              <li className={c.row}>
                <span className={c.ic}><Icon name="phone" /></span>
                <div>
                  <small>{t.phoneTitle}</small>
                  {CHANNELS.phones.map((p) => (
                    <a key={p.href} href={p.href}><span className={c.ltr}>{p.label}</span></a>
                  ))}
                </div>
              </li>
            </ul>
            <div className={c.reply}>
              <Icon name="headset" className="i-sm" />
              <div><b>{t.reply}</b>{dict.footer.supportSub}</div>
            </div>
          </aside>

          <section className={`${c.formCol} ${c.formCard}`} id="form" aria-labelledby="form-title">
            <h2 id="form-title">{t.formTitle}</h2>
            <p className={c.sub}>{t.formSub}</p>
            <ContactForm kind="contact" locale={locale} t={dict.forms.form} labels={t} auth={dict.auth} />
          </section>
        </div>
      </div>
    </>
  );
}
