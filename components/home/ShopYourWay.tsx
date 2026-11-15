import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import SectionHead from "./SectionHead";
import { regionLabel } from "@/components/ui/ProductCard";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmtCount } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/** Fill "{min}"/"{max}" in a message with nodes (prices render in the visitor's currency). */
function fill(message: string, parts: Record<string, ReactNode>): ReactNode {
  return message.split(/(\{\w+\})/).map((chunk, i) => {
    const key = chunk.match(/^\{(\w+)\}$/)?.[1];
    return <Fragment key={i}>{key && key in parts ? parts[key] : chunk}</Fragment>;
  });
}

/** "Shop by region or budget": live product counts per region and per USD selling-price band. */
export default function ShopYourWay({ home, locale, t, regions }: { home: Home; locale: Locale; t: Dictionary["shopWay"]; regions: Dictionary["regions"] }) {
  if (!home.regions.length && !home.budgets.length) return null;
  const count = (n: number) => fmtCount(t.products, n, locale, formatCount(n, locale));
  return (
    <section className="section container" id="shop-your-way" aria-labelledby="way-title">
      <SectionHead id="way-title" eyebrow={t.eyebrow} title={t.title} sub={t.sub} />
      <div className={s.way}>
        {home.regions.length ? (
          <div className={s.wayPanel}>
            <h3 className={s.wayH}><Icon name="globe" className="i-sm" />{t.regionTitle}</h3>
            <ul className={s.regionGrid}>
              {home.regions.map((r) => (
                <li key={r.code}>
                  <Link href={routes.shop(locale, { region: r.code })} className={s.region}>
                    <span className={s.regionCode} aria-hidden="true">{r.code === "GLOBAL" ? <Icon name="globe" className="i-sm" /> : r.code}</span>
                    <span className={s.regionTxt}><b>{regionLabel(r.code, regions)}</b><span>{count(r.productCount)}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {home.budgets.length ? (
          <div className={s.wayPanel}>
            <h3 className={s.wayH}><Icon name="tag" className="i-sm" />{t.budgetTitle}</h3>
            <ul className={s.budgetList}>
              {home.budgets.map((b) => {
                const min = <Price usd={b.min} whole />;
                const max = b.max !== null ? <Price usd={b.max} whole /> : null;
                const label = b.min === 0 && max ? fill(t.under, { max }) : max ? fill(t.between, { min, max }) : fill(t.over, { min });
                return (
                  <li key={b.min}>
                    <Link href={routes.shop(locale, { price: `${b.min}-${b.max ?? ""}` })} className={s.budget}>
                      <b>{label}</b>
                      <span className={s.budgetCount}>{count(b.productCount)}</span>
                      <Icon name="arrow-right" className="i-sm flip" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
