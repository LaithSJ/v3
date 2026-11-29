import Image from "next/image";
import Link from "next/link";
import Icon, { type IconName } from "@/components/ui/Icon";
import PaymentMarks from "@/components/ui/PaymentMarks";
import { routes } from "@/lib/routes";
import { SUPPORT_EMAIL } from "@/lib/seo";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Navigation } from "@/lib/api/schemas";
import s from "./Chrome.module.css";

/** Public contact channels and profiles, as listed on the current site's footer. */
const WHATSAPP = { href: "https://wa.me/201040138262", label: "+20 104 013 8262" };
const PHONE_UAE = { href: "tel:+971586648108", label: "+971 58 664 8108" };
const SOCIALS: { name: IconName; label: string; href: string }[] = [
  { name: "facebook", label: "Facebook", href: "https://www.facebook.com/egiftlyOfficial" },
  { name: "instagram", label: "Instagram", href: "https://www.instagram.com/egiftly.e/" },
  { name: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/company/egiftly" },
];
const SHOP_LINKS = 6;

export default function Footer({ locale, dict, nav, year }: { locale: Locale; dict: Dictionary; nav: Navigation; year: number }) {
  const t = dict.footer;
  const contacts: { icon: IconName; label: string; value: string; href: string; ltr?: boolean; external?: boolean }[] = [
    { icon: "mail", label: t.email, value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}`, ltr: true },
    { icon: "message", label: t.whatsapp, value: WHATSAPP.label, href: WHATSAPP.href, ltr: true, external: true },
    { icon: "phone", label: t.phoneUae, value: PHONE_UAE.label, href: PHONE_UAE.href, ltr: true },
  ];

  return (
    <footer className={s.footer}>
      <div className="container">
        <div className={s.support}>
          <div className={s.supportIntro}>
            <span className={s.supportIc}><Icon name="headset" /></span>
            <div>
              <h2>{t.supportTitle}</h2>
              <p>{t.supportSub}</p>
            </div>
          </div>
          <ul className={s.contacts}>
            {contacts.map((c) => (
              <li key={c.icon}>
                <a href={c.href} className={s.contact} {...(c.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  <Icon name={c.icon} />
                  <span><small>{c.label}</small><b dir={c.ltr ? "ltr" : undefined}>{c.value}</b></span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className={s.top}>
          <div className={s.about}>
            <Link href={routes.home(locale)} className={s.footLogo} aria-label={dict.a11y.home}>
              <Image src="/media/logo-tight.webp" alt="" width={535} height={178} sizes="90px" />
            </Link>
            <p>{t.about}</p>
            <address className={s.office}>
              <b>{t.office}</b>
              <span dir="ltr">Building A1, Dubai Digital Park<br />Dubai Silicon Oasis, Dubai<br />United Arab Emirates</span>
            </address>
            <div className={s.followLabel}>{t.follow}</div>
            <ul className={s.socials}>
              {SOCIALS.map((so) => (
                <li key={so.name}>
                  <a href={so.href} target="_blank" rel="noopener noreferrer" aria-label={so.label} title={so.label}><Icon name={so.name} /></a>
                </li>
              ))}
            </ul>
          </div>
          <nav className={s.col} aria-labelledby="ft-shop">
            <h3 id="ft-shop">{t.shop}</h3>
            <ul>
              {nav.categories.slice(0, SHOP_LINKS).map((c) => (
                <li key={c.slug}><Link href={routes.category(locale, c.slug)}>{c.name}</Link></li>
              ))}
              <li><Link href={routes.direct(locale)}>{dict.header.topup}</Link></li>
              <li><Link href={routes.range(locale)}>{dict.range.crumb}</Link></li>
              <li><Link href={routes.shop(locale)} className={s.more}>{t.allCategories}<Icon name="arrow-right" className="i-xs flip" /></Link></li>
            </ul>
          </nav>
          <nav className={s.col} aria-labelledby="ft-help">
            <h3 id="ft-help">{t.help}</h3>
            <ul>
              <li><Link href={routes.contact(locale)}>{t.contact}</Link></li>
              <li><Link href={routes.support(locale)}>{t.tickets}</Link></li>
              <li><Link href={routes.site(locale, "faq")}>{t.faq}</Link></li>
              <li><Link href={routes.orders(locale)}>{dict.announce.track}</Link></li>
              <li><Link href={routes.site(locale, "refund")}>{t.refund}</Link></li>
            </ul>
          </nav>
          <nav className={s.col} aria-labelledby="ft-company">
            <h3 id="ft-company">{t.company}</h3>
            <ul>
              <li><Link href={routes.site(locale, "about-us")}>{t.about_us}</Link></li>
              <li><Link href={routes.site(locale, "bulk")}>{t.bulk}</Link></li>
              <li><Link href={routes.site(locale, "documentation")}>{t.docs}</Link></li>
              <li><Link href={`${routes.home(locale)}#bestsellers`}>{dict.header.bestSellers}</Link></li>
            </ul>
          </nav>
          <div className={`${s.col} ${s.pay}`}>
            <h3>{t.payments}</h3>
            <div className={s.payList}><PaymentMarks methods={nav.paymentMethods} /></div>
            <div className={s.secure}><Icon name="shield" /><span>{t.secure}</span></div>
          </div>
        </div>

        <div className={s.bot}>
          <span>{fmt(t.rights, { year })}</span>
          <nav className={s.botLinks} aria-label={t.company}>
            <Link href={routes.site(locale, "terms")}>{t.terms}</Link>
            <Link href={routes.site(locale, "privacy")}>{t.privacy}</Link>
            <Link href={routes.site(locale, "refund")}>{t.refund}</Link>
            <a href="/sitemap.xml">{t.sitemap}</a>
          </nav>
        </div>
        <p className={s.legal}>{t.regNo} · {t.legal}</p>
      </div>
    </footer>
  );
}
