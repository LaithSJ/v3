import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/**
 * Short FAQ. Answers restate the site's FAQ page (content table, page "faq"); keep them in sync.
 * Native <details> so it works without JavaScript and every answer is in the HTML for search engines.
 */
export default function Faq({ locale, t }: { locale: Locale; t: Dictionary["faq"] }) {
  return (
    <section className="section container" id="faq" aria-labelledby="faq-title">
      <div className={s.faq}>
        <div className={s.faqIntro}>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 className="sec-title" id="faq-title">{t.title}</h2>
          <p className="sec-sub">{t.sub}</p>
          <div className={s.faqLinks}>
            <Link href={routes.site(locale, "faq")} className="link-arrow"><span>{t.all}</span><Icon name="arrow-right" className="i-sm flip" /></Link>
            <Link href={routes.contact(locale)} className="link-arrow"><span>{t.contact}</span><Icon name="arrow-right" className="i-sm flip" /></Link>
          </div>
        </div>
        <div className={s.faqList}>
          {t.items.map((item, i) => (
            <details key={item.q} className={s.qa} name="home-faq" open={i === 0}>
              <summary><span>{item.q}</span><Icon name="plus" className={s.qaIc} /></summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
