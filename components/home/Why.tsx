import Link from "next/link";
import Icon, { type IconName } from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import { formatCount, formatCountPlus } from "@/lib/format";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const ICONS: IconName[] = ["zap", "shield", "globe", "headset"];

export default function Why({ home, locale, t }: { home: Home; locale: Locale; t: Dictionary["why"] }) {
  return (
    <section className="section container" aria-labelledby="why-title">
      <div className={s.why}>
        <div>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 className="sec-title" id="why-title">{t.title}</h2>
          <p className="sec-sub">{t.sub}</p>
          <div className={s.whyStats}>
            <div><b>{formatCountPlus(home.stats.products, locale)}</b><span>{t.statProducts}</span></div>
            <div><b>{formatCount(home.stats.brands, locale)}</b><span>{t.statBrands}</span></div>
            <div><b>{formatCount(home.categories.length, locale)}</b><span>{t.statCategories}</span></div>
          </div>
          <Link href={routes.site(locale, "faq")} className="link-arrow"><span>{t.link}</span><Icon name="arrow-right" className="i-sm flip" /></Link>
        </div>
        <div className={s.whyGrid}>
          {t.cards.map((c, i) => (
            <div key={c.title} className={s.whyCard}>
              <span className={s.whyIc}><Icon name={ICONS[i]} /></span>
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
