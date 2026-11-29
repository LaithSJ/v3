"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { cardStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { TopupBrandTile } from "@/lib/topup/schemas";
import { useSite } from "@/components/providers/SiteProvider";
import s from "./Direct.module.css";

type T = Dictionary["direct"]["picker"];

/** The brand picker: one tile per brand that can be topped up now. A search box appears once there are enough brands to need one. */
export default function Picker({ brands, locale, t }: { brands: TopupBrandTile[]; locale: Locale; t: T }) {
  const [q, setQ] = useState("");
  const { price } = useSite();
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => (needle ? brands.filter((b) => b.name.toLowerCase().includes(needle)) : brands), [brands, needle]);
  const nf = new Intl.NumberFormat(intlLocale(locale));

  return (
    <>
      {brands.length > 8 ? (
        <div className={s.search}>
          <Icon name="search" className="i-sm" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.searchLabel} autoComplete="off" maxLength={60} />
        </div>
      ) : null}
      {shown.length ? (
        <ul className={s.grid} style={{ listStyle: "none", margin: 0, padding: 0, marginTop: brands.length > 8 ? 16 : 0 }}>
          {shown.map((b) => (
            <li key={b.slug} style={{ display: "contents" }}>
              <Link href={routes.directBrand(locale, b.slug)} className={s.tile} style={{ ["--tint" as string]: cardStyle(b.slug, b.name, b.categorySlug).accent }}>
                <span className={s.tileArt}>
                  <span><GiftCard brandSlug={b.slug} brandName={b.name} categorySlug={b.categorySlug} image={b.image} seed={`direct-${b.slug}`} /></span>
                </span>
                <span className={s.tileBody}>
                  <b>{b.name}</b>
                  <span className={s.tileMeta}>
                    <span>{fmtCount(t.amounts, b.products, locale, nf.format(b.products))}</span>
                    <span>{fmt(t.from, { price: price(b.fromPrice) })}</span>
                  </span>
                </span>
                <span className={s.tileGo}>
                  {t.cta}
                  <span><Icon name="arrow-right" className="i-sm flip" /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.none} role="status">{fmt(t.searchEmpty, { q: q.trim() })}</p>
      )}
    </>
  );
}
