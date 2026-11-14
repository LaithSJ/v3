import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import PaymentMarks from "@/components/ui/PaymentMarks";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Navigation } from "@/lib/api/schemas";
import s from "./Chrome.module.css";

export default function Footer({ locale, dict, nav, year }: { locale: Locale; dict: Dictionary; nav: Navigation; year: number }) {
  const t = dict.footer;
  return (
    <footer className={s.footer}>
      <div className="container">
        <div className={s.top}>
          <div className={s.about}>
            <Link href={routes.home(locale)} className={s.footLogo} aria-label={dict.a11y.home}>
              <Image src="/media/logo.webp" alt="" width={779} height={320} sizes="90px" />
            </Link>
            <p>{t.about}</p>
          </div>
          <nav className={s.col} aria-labelledby="ft-shop">
            <h3 id="ft-shop">{t.shop}</h3>
            <ul>
              {nav.categories.map((c) => (
                <li key={c.slug}><Link href={routes.category(locale, c.slug)}>{c.name}</Link></li>
              ))}
              <li><Link href={`${routes.home(locale)}#bestsellers`}>{dict.header.bestSellers}</Link></li>
            </ul>
          </nav>
          <nav className={s.col} aria-labelledby="ft-service">
            <h3 id="ft-service">{t.service}</h3>
            <ul>
              <li><Link href={routes.contact(locale)}>{t.contact}</Link></li>
              <li><Link href={routes.site(locale, "faq")}>{t.faq}</Link></li>
              <li><Link href={routes.site(locale, "refund")}>{t.refund}</Link></li>
              <li><Link href={routes.orders(locale)}>{dict.announce.track}</Link></li>
            </ul>
          </nav>
          <nav className={s.col} aria-labelledby="ft-company">
            <h3 id="ft-company">{t.company}</h3>
            <ul>
              <li><Link href={routes.site(locale, "about-us")}>{t.about_us}</Link></li>
              <li><Link href={routes.site(locale, "bulk")}>{t.bulk}</Link></li>
              <li><Link href={routes.site(locale, "documentation")}>{t.docs}</Link></li>
              <li><Link href={routes.site(locale, "terms")}>{t.terms}</Link></li>
              <li><Link href={routes.site(locale, "privacy")}>{t.privacy}</Link></li>
            </ul>
          </nav>
          <div className={`${s.col} ${s.pay}`}>
            <h3>{t.payments}</h3>
            <div className={s.payList}><PaymentMarks methods={nav.paymentMethods} labels={dict.payments} /></div>
            <div className={s.secure}><Icon name="shield" /><span>{t.secure}</span></div>
          </div>
        </div>
        <div className={s.bot}>
          <span>{fmt(t.rights, { year })}</span>
          <div className={s.botLinks}>
            <Link href={routes.site(locale, "terms")}>{t.terms}</Link>
            <Link href={routes.site(locale, "privacy")}>{t.privacy}</Link>
            <a href="/sitemap.xml">{t.sitemap}</a>
          </div>
        </div>
        <p className={s.legal}>{t.legal}</p>
      </div>
    </footer>
  );
}
