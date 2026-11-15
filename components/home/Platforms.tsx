import Link from "next/link";
import Icon, { isIconName } from "@/components/ui/Icon";
import SectionHead from "./SectionHead";
import { cardStyle, platformStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmtCount } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

export default function Platforms({ platforms, locale, t }: { platforms: Home["platforms"]; locale: Locale; t: Dictionary["platforms"] }) {
  if (!platforms.length) return null;
  return (
    <section className="section container" aria-labelledby="plat-title">
      <SectionHead id="plat-title" eyebrow={t.eyebrow} title={t.title} />
      <div className={s.platGrid}>
        {platforms.map((b) => {
          const ps = platformStyle(b.slug, b.name, b.categorySlug);
          return (
            <Link
              key={b.slug}
              href={routes.brand(locale, b.categorySlug, b.slug)}
              className={`${s.plat} ${ps.light ? s.light : ""}`}
              style={{ ["--pb" as string]: ps.background, ["--pf" as string]: ps.foreground, ["--pb-sh" as string]: cardStyle(b.slug, b.name, b.categorySlug).swatch }}
            >
              <span className={s.pIc}><Icon name={isIconName(ps.icon) ? ps.icon : "grid"} /></span>
              <div>
                <div className={s.pName}>{b.name}</div>
                <div className={s.pSub}><span>{fmtCount(t.products, b.productCount, locale, formatCount(b.productCount, locale))}</span><Icon name="arrow-right" className="flip" /></div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
