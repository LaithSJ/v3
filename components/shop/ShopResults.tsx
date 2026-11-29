"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import BrandMark from "@/components/ui/BrandMark";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import ProductCard, { regionLabel, type ProductLabels } from "@/components/ui/ProductCard";
import { cardStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { hasFilters, shopHref, toggleList, type ShopBase, type ShopParams } from "@/lib/shop";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { SearchResults } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Shop.module.css";

type T = Dictionary["shop"];
const BRANDS_SHOWN = 8;
const REGIONS_SHOWN = 10;
const RECENT_KEY = "egiftly_recent_searches";

/** Fill {min}/{max} with nodes (prices render in the visitor's currency). */
function fill(message: string, parts: Record<string, ReactNode>): ReactNode {
  return message.split(/(\{\w+\})/).map((chunk, i) => {
    const key = chunk.match(/^\{(\w+)\}$/)?.[1];
    return <span key={i}>{key && key in parts ? parts[key] : chunk}</span>;
  });
}

function priceLabel(min: number, max: number | null, t: T): ReactNode {
  const lo = <Price usd={min} whole />;
  const hi = max !== null ? <Price usd={max} whole /> : null;
  const text = min === 0 && hi ? fill(t.under, { max: hi }) : hi ? fill(t.between, { min: lo, max: hi }) : fill(t.over, { min: lo });
  return <span>{text}</span>;
}

/** Remember a search for the header's "Recent searches" (newest first, 6 max). */
export function rememberSearch(q: string) {
  try {
    const list = (JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[]).filter((x) => x.toLowerCase() !== q.toLowerCase());
    localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...list].slice(0, 6)));
  } catch {
    /* storage unavailable: recent searches are a convenience */
  }
}

/**
 * Results with filters. On a catalogue tree page, `base` keeps filter links on that page,
 * `heading` names the node (its own name, e.g. "Shahid Bahrain") and `extra` (e.g. "browse by country" chips) sits under the heading.
 */
export default function ShopResults({ data, params, locale, t, labels, base, heading, extra }: { data: SearchResults; params: ShopParams; locale: Locale; t: T; labels: ProductLabels; base?: ShopBase; heading?: string; extra?: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheet, setSheet] = useState(false);
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);
  const n = (v: number) => nf.format(v);

  const go = (changes: ShopParams, scrollTop = false) => {
    startTransition(() => router.push(shopHref(locale, params, changes, base), { scroll: false }));
    if (scrollTop) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    if (params.q) rememberSearch(data.corrected ?? params.q);
    // show the query in the header search box
    window.dispatchEvent(new CustomEvent("egiftly:query", { detail: params.q ?? "" }));
  }, [params.q, data.corrected]);

  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [sheet]);

  const q = params.q ?? "";
  const filtered = hasFilters(params);
  const pages = Math.max(1, Math.ceil(data.total / data.perPage));
  const activeCount =
    data.applied.category.filter((c) => c !== base?.locked.category).length + data.applied.brand.filter((b) => b !== base?.locked.brand).length +
    data.applied.region.length + data.applied.type.length + (data.applied.price ? 1 : 0) + (data.applied.sale ? 1 : 0);

  // ---------------------------------------------------------------- chips
  const catName = (slug: string) => data.facets.categories.find((c) => c.slug === slug)?.name ?? slug;
  const brandName = (slug: string) => data.facets.brands.find((b) => b.slug === slug)?.name ?? slug;
  // without a query, name what is being browsed: one brand, else one category
  const browsingTitle =
    data.applied.brand.length === 1 ? brandName(data.applied.brand[0])
    : data.applied.category.length === 1 ? catName(data.applied.category[0])
    : t.titleAll;
  const appliedPrice = data.applied.price ? data.facets.prices.find((p) => `${p.min}-${p.max ?? ""}` === data.applied.price) : undefined;
  const chips: { key: string; label: ReactNode; remove: ShopParams }[] = [
    ...data.applied.category.map((c) => ({ key: `c${c}`, label: catName(c), remove: { category: toggleList(params.category, c) } })),
    ...data.applied.brand.map((b) => ({ key: `b${b}`, label: brandName(b), remove: { brand: toggleList(params.brand, b) } })),
    ...data.applied.region.map((r) => ({ key: `r${r}`, label: regionLabel(r, labels.regions) ?? r, remove: { region: toggleList(params.region?.toUpperCase(), r) } })),
    ...data.applied.type.map((ty) => ({ key: `t${ty}`, label: (t.types as Record<string, string>)[ty] ?? ty, remove: { type: toggleList(params.type, ty) } })),
    ...(data.applied.price ? [{ key: "price", label: appliedPrice ? priceLabel(appliedPrice.min, appliedPrice.max, t) : data.applied.price, remove: { price: "" } }] : []),
    ...(data.applied.sale ? [{ key: "sale", label: t.onSale, remove: { sale: "" } }] : []),
  ].filter((c) => c.key !== `c${base?.locked.category}` && c.key !== `b${base?.locked.brand}`); // the page itself is that filter
  const clearAll: ShopParams = { category: "", brand: "", region: "", type: "", price: "", sale: "", ...(base?.locked ?? {}) };
  // nothing found and nothing to narrow: the empty state takes the whole width
  const bare = !data.total && !filtered;

  const filters = (
    <Filters
      data={data}
      params={params}
      t={t}
      regions={labels.regions}
      regionLinks={base?.regionLinks}
      brandLinks={base?.brandLinks}
      navigate={(href) => startTransition(() => router.push(href))}
      n={n}
      onChange={(c) => go(c)}
    />
  );

  return (
    <div className={`${s.results} ${pending ? s.pending : ""}`} aria-busy={pending}>
      {/* ------------------------------------------------ head */}
      <header className={s.head}>
        <h1>{q ? fmt(t.titleQuery, { q: data.corrected ?? q }) : (heading ?? browsingTitle)}</h1>
        <p className={s.meta}>
          <b>{fmtCount(t.count, data.total, locale, n(data.total))}</b>
          <Icon name="zap" className="i-xs" />
          <span>{t.instant}</span>
        </p>
        {data.corrected ? (
          <p className={s.corrected}>
            {t.corrected} <b>{data.corrected}</b>. {t.insteadOf}{" "}
            <Link href={shopHref(locale, {}, { q })} prefetch={false}>“{q}”</Link>
          </p>
        ) : null}
        {data.related.length && data.total && !(base && !q) ? (
          <div className={s.related}>
            <span>{q ? t.related : t.popular}</span>
            {data.related.map((r) => (
              <Link key={r} href={shopHref(locale, {}, { q: r })} className={s.chip} prefetch={false}>
                <Icon name="search" className="i-xs" />{r}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {extra}

      {/* ------------------------------------------------ spotlight */}
      {data.spotlight && data.page === 1 ? <Spotlight sp={data.spotlight} locale={locale} t={t} regions={labels.regions} onOnly={(slug) => go({ brand: slug })} count={fmtCount(t.count, data.spotlight.count, locale, n(data.spotlight.count))} /> : null}

      {bare ? <Empty q={q} filtered={false} data={data} locale={locale} t={t} onClear={() => go(clearAll)} /> : null}

      <div className={s.body} hidden={bare}>
        {/* ------------------------------------------------ filters */}
        <aside className={`${s.aside} ${sheet ? s.sheetOpen : ""}`} aria-label={t.filters}>
          <div className={s.sheetHead}>
            <b>{t.filters}</b>
            {activeCount ? <button type="button" className={s.textBtn} onClick={() => go(clearAll)}>{t.clearAll}</button> : null}
            <button type="button" className={s.iconBtn} aria-label={t.close} onClick={() => setSheet(false)}><Icon name="x" /></button>
          </div>
          <div className={s.sheetBody}>{filters}<div className={s.fade} aria-hidden="true" /></div>
          <div className={s.sheetFoot}>
            <button type="button" className="btn btn-dark" onClick={() => setSheet(false)}>
              {t.showResults} · {n(data.total)}
            </button>
          </div>
        </aside>
        {sheet ? <div className={s.scrim} onClick={() => setSheet(false)} aria-hidden="true" /> : null}

        {/* ------------------------------------------------ results */}
        <section className={s.main} aria-live="polite">
          <div className={s.toolbar}>
            <button type="button" className={s.filtersBtn} onClick={() => setSheet(true)}>
              <Icon name="sliders" className="i-sm" />{t.filters}{activeCount ? <span className={s.badge}>{activeCount}</span> : null}
            </button>
            <div className={s.chips}>
              {chips.map((c) => (
                <button key={c.key} type="button" className={s.fchip} onClick={() => go(c.remove)}>
                  <span>{c.label}</span><Icon name="x" className="i-xs" />
                </button>
              ))}
              {chips.length > 1 ? <button type="button" className={s.textBtn} onClick={() => go(clearAll)}>{t.clearAll}</button> : null}
            </div>
            <label className={s.sort}>
              <Icon name="sort" className="i-sm" />
              <span className={s.sortLabel}>{t.sort}:</span>
              <select value={data.sort} onChange={(e) => go({ sort: e.target.value })} aria-label={t.sort}>
                {Object.entries(t.sorts)
                  .filter(([k]) => k !== "relevance" || q)
                  .map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <Icon name="chevron-down" className={`i-xs ${s.sortChev}`} />
            </label>
          </div>

          {pending ? <div className={s.progress} role="status" aria-label={t.loading}><i /></div> : null}

          {data.products.length ? (
            <>
              <div className={s.grid}>
                {data.products.map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
              </div>
              <Pagination page={data.page} pages={pages} total={data.total} perPage={data.perPage} params={params} locale={locale} t={t} n={n} base={base} />
            </>
          ) : (
            <Empty q={q} filtered={filtered} data={data} locale={locale} t={t} onClear={() => go(clearAll)} />
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- filters

function Filters({ data, params, t, regions, regionLinks, brandLinks, navigate, n, onChange }: { data: SearchResults; params: ShopParams; t: T; regions: Dictionary["regions"]; regionLinks?: Record<string, string>; brandLinks?: Record<string, string>; navigate: (href: string) => void; n: (v: number) => string; onChange: (c: ShopParams) => void }) {
  const [brandQ, setBrandQ] = useState("");
  const [allBrands, setAllBrands] = useState(false);
  const [allRegions, setAllRegions] = useState(false);
  const f = data.facets;
  const a = data.applied;

  const brands = f.brands
    .filter((b) => !brandQ || b.name.toLowerCase().includes(brandQ.toLowerCase()))
    .sort((x, y) => Number(a.brand.includes(y.slug)) - Number(a.brand.includes(x.slug)));
  const shownBrands = allBrands || brandQ ? brands : brands.slice(0, BRANDS_SHOWN);
  const types = f.types;

  /** Toggle a brand; when one is ADDED, picked categories that none of the picked brands belong to are unticked. */
  const brandChange = (slug: string): ShopParams => {
    const brand = toggleList(params.brand, slug);
    const changes: ShopParams = { brand, sub_brand: "", brand_country: "" };
    if (!a.brand.includes(slug) && a.category.length) {
      const brandCat = (b: string) => f.brands.find((x) => x.slug === b)?.categorySlug;
      const cats = brand.split(",").filter(Boolean).map(brandCat);
      if (cats.every(Boolean)) changes.category = a.category.filter((c) => cats.includes(c)).join(",");
    }
    return changes;
  };

  /** Toggle a category; picked brands that don't belong to the new category set are dropped. */
  const categoryChange = (slug: string): ShopParams => {
    const category = toggleList(params.category, slug);
    const cats = category.split(",").filter(Boolean);
    const brandCat = (b: string) => f.brands.find((x) => x.slug === b)?.categorySlug;
    const brand = cats.length ? a.brand.filter((b) => !brandCat(b) || cats.includes(brandCat(b)!)).join(",") : params.brand ?? "";
    // a country / sub-brand pick only fits its own brand: drop them when the brands changed
    return brand === (params.brand ?? "") ? { category, brand } : { category, brand, sub_brand: "", brand_country: "" };
  };
  const regionList = allRegions ? f.regions : f.regions.filter((r, i) => i < REGIONS_SHOWN || a.region.includes(r.code));

  return (
    <>
      {f.categories.length > 1 || a.category.length ? (
        <Group title={t.category} count={a.category.length}>
          {f.categories.map((c) => (
            <Check key={c.slug} checked={a.category.includes(c.slug)} label={c.name} count={n(c.count)} dim={!c.count && !a.category.includes(c.slug)} onChange={() => onChange(categoryChange(c.slug))} />
          ))}
        </Group>
      ) : null}

      {f.brands.length > 1 || a.brand.length ? (
        <Group title={t.brand} count={a.brand.length}>
          {f.brands.length > BRANDS_SHOWN ? (
            <div className={s.fSearch}>
              <Icon name="search" className="i-sm" />
              <input type="search" value={brandQ} placeholder={t.searchBrands} aria-label={t.searchBrands} onChange={(e) => setBrandQ(e.target.value)} />
            </div>
          ) : null}
          <div className={allBrands || brandQ ? s.longList : undefined}>
            {shownBrands.map((b) => (
              <Check
                key={b.slug}
                checked={a.brand.includes(b.slug)}
                label={<><BrandMark slug={b.slug} name={b.name} category={b.categorySlug} image={b.image} box={30} swatchClass={s.swatch} />{b.name}</>}
                count={n(b.count)}
                dim={!b.count && !a.brand.includes(b.slug)}
                onChange={() => (brandLinks?.[b.slug] ? navigate(brandLinks[b.slug]) : onChange(brandChange(b.slug)))}
              />
            ))}
          </div>
          {!shownBrands.length ? <p className={s.fNone}>{t.noBrands}</p> : null}
          {!brandQ && brands.length > BRANDS_SHOWN ? (
            <button type="button" className={s.more} onClick={() => setAllBrands((v) => !v)}>
              {allBrands ? t.showLess : fmt(t.showAll, { n: n(brands.length) })}
              <Icon name="chevron-down" className={`i-xs ${allBrands ? s.up : ""}`} />
            </button>
          ) : null}
        </Group>
      ) : null}

      {(a.brand.length || a.brandCountry.length) && (f.subBrands.length > 1 || a.subBrand.length) ? (
        <Group title={t.subBrand} count={a.subBrand.length}>
          {f.subBrands.map((b) => (
            <Check
              key={b.slug}
              checked={a.subBrand.includes(b.slug)}
              label={<><BrandMark slug={b.slug} name={b.name} image={null} box={30} swatchClass={s.swatch} />{b.name}</>}
              count={n(b.count)}
              dim={!b.count && !a.subBrand.includes(b.slug)}
              onChange={() => onChange({ sub_brand: toggleList(params.sub_brand, b.slug) })}
            />
          ))}
        </Group>
      ) : null}

      {f.regions.length > 1 || a.region.length ? (
        <Group title={t.region} count={a.region.length}>
          <div className={s.pills}>
            {regionList.map((r) => {
              const inner = (
                <>
                  {r.code === "GLOBAL" ? <Icon name="globe" className="i-xs" /> : null}
                  {regionLabel(r.code, regions)}
                  <small>{n(r.count)}</small>
                </>
              );
              const href = r.count ? regionLinks?.[r.code] : undefined;
              return href ? (
                <Link key={r.code} href={href} className={s.pill}>{inner}</Link>
              ) : (
                <button
                  key={r.code}
                  type="button"
                  className={`${s.pill} ${a.region.includes(r.code) ? s.pillOn : ""} ${!r.count && !a.region.includes(r.code) ? s.dim : ""}`}
                  aria-pressed={a.region.includes(r.code)}
                  onClick={() => onChange({ region: toggleList(params.region?.toUpperCase(), r.code) })}
                >
                  {inner}
                </button>
              );
            })}
          </div>
          {f.regions.length > REGIONS_SHOWN ? (
            <button type="button" className={s.more} onClick={() => setAllRegions((v) => !v)}>
              {allRegions ? t.showLess : fmt(t.showAll, { n: n(f.regions.length) })}
              <Icon name="chevron-down" className={`i-xs ${allRegions ? s.up : ""}`} />
            </button>
          ) : null}
        </Group>
      ) : null}

      <Group title={t.price} count={a.price ? 1 : 0}>
        {f.prices.map((p) => {
          const key = `${p.min}-${p.max ?? ""}`;
          return (
            <Check
              key={key}
              radio
              checked={a.price === key}
              disabled={!p.count && a.price !== key}
              label={priceLabel(p.min, p.max, t)}
              count={n(p.count)}
              onChange={() => onChange({ price: a.price === key ? "" : key })}
            />
          );
        })}
      </Group>

      {types.length > 1 || a.type.length ? (
        <Group title={t.type} count={a.type.length}>
          {types.map((ty) => (
            <Check key={ty.key} checked={a.type.includes(ty.key)} label={(t.types as Record<string, string>)[ty.key] ?? ty.key} count={n(ty.count)} dim={!ty.count && !a.type.includes(ty.key)} onChange={() => onChange({ type: toggleList(params.type, ty.key) })} />
          ))}
        </Group>
      ) : null}

      {f.sale || a.sale ? (
        <Group title={t.deals} count={a.sale ? 1 : 0}>
          <Check checked={a.sale} label={t.onSale} count={n(f.sale)} onChange={() => onChange({ sale: a.sale ? "" : "1" })} />
        </Group>
      ) : null}
    </>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`${s.group} ${open ? "" : s.closed}`}>
      <button type="button" className={s.groupHead} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{title}</span>
        {count ? <span className={s.selN}>{count}</span> : null}
        <Icon name="chevron-down" className={`i-sm ${s.groupChev}`} />
      </button>
      {open ? <div className={s.groupBody}>{children}</div> : null}
    </div>
  );
}

function Check({ checked, label, count, onChange, radio, disabled, dim }: { checked: boolean; label: ReactNode; count: string; onChange: () => void; radio?: boolean; disabled?: boolean; dim?: boolean }) {
  return (
    <label className={`${s.check} ${disabled ? s.disabled : ""} ${dim ? s.dim : ""}`}>
      <input type={radio ? "radio" : "checkbox"} checked={checked} disabled={disabled} onChange={onChange} onClick={radio && checked ? onChange : undefined} />
      <span className={`${s.box} ${radio ? s.round : ""}`} aria-hidden="true"><Icon name="check" /></span>
      <span className={s.checkLabel}>{label}</span>
      <span className={s.count}>{count}</span>
    </label>
  );
}

// ---------------------------------------------------------------- spotlight

function Spotlight({ sp, locale, t, regions, onOnly, count }: { sp: NonNullable<SearchResults["spotlight"]>; locale: Locale; t: T; regions: Dictionary["regions"]; onOnly: (slug: string) => void; count: string }) {
  const b = sp.brand;
  const style = cardStyle(b.slug, b.name, b.categorySlug);
  return (
    <section className={s.spot} style={{ ["--sb" as string]: style.swatch }} aria-label={t.spotlight}>
      <div className={s.spotArt}><GiftCard brandSlug={b.slug} brandName={b.name} categorySlug={b.categorySlug} faceValue={sp.top.faceValue} image={b.image} seed={sp.top.slug} /></div>
      <div className={s.spotTxt}>
        <span className={s.spotKicker}><Icon name="star" className="i-xs" />{t.spotlight}</span>
        <h2>{b.name}</h2>
        <div className={s.spotMeta}>
          <span><b>{count}</b></span>
          <span>{t.from} <b><Price usd={sp.fromPrice} /></b></span>
          {sp.regions.length ? <span><Icon name="globe" className="i-xs" />{sp.regions.map((r) => regionLabel(r, regions)).join(" · ")}</span> : null}
        </div>
      </div>
      <div className={s.spotAct}>
        <Link href={routes.brand(locale, b.categorySlug, b.slug)} className="btn btn-dark btn-sm">{fmt(t.shopBrand, { brand: b.name })}</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOnly(b.slug)}>{fmt(t.onlyBrand, { brand: b.name })}</button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- pagination & empty

function Pagination({ page, pages, total, perPage, params, locale, t, n, base }: { page: number; pages: number; total: number; perPage: number; params: ShopParams; locale: Locale; t: T; n: (v: number) => string; base?: ShopBase }) {
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  const nums = [...new Set([1, page - 1, page, page + 1, pages].filter((p) => p >= 1 && p <= pages))].sort((x, y) => x - y);
  const href = (p: number) => shopHref(locale, params, { page: String(p) }, base);
  return (
    <div className={s.paging}>
      <p>{fmt(t.showing, { from: n(from), to: n(to), total: n(total) })}</p>
      <div className={s.bar}><i style={{ width: `${(to / total) * 100}%` }} /></div>
      {pages > 1 ? (
        <nav className={s.pages} aria-label={t.pagination}>
          {page > 1 ? <Link href={href(page - 1)} className={s.pageBtn} rel="prev"><Icon name="chevron-right" className={`i-sm ${s.prevIc}`} /><span>{t.prev}</span></Link> : <span />}
          <div className={s.nums}>
            {nums.map((p, i) => (
              <span key={p} className={s.numWrap}>
                {i > 0 && p - nums[i - 1] > 1 ? <span className={s.gap}>…</span> : null}
                {p === page ? <span className={`${s.num} ${s.numOn}`} aria-current="page">{n(p)}</span> : <Link href={href(p)} className={s.num}>{n(p)}</Link>}
              </span>
            ))}
          </div>
          {page < pages ? <Link href={href(page + 1)} className={s.pageBtn} rel="next"><span>{t.next}</span><Icon name="chevron-right" className="i-sm flip" /></Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}

function Empty({ q, filtered, data, locale, t, onClear }: { q: string; filtered: boolean; data: SearchResults; locale: Locale; t: T; onClear: () => void }) {
  return (
    <div className={s.empty}>
      <span className={s.emptyIc}><Icon name="search" /></span>
      <h2>{filtered ? t.emptyFiltered : q ? fmt(t.emptyTitle, { q }) : t.emptyFiltered}</h2>
      <p>{filtered ? t.emptyHintFiltered : t.emptyHint}</p>
      {filtered ? (
        <button type="button" className="btn btn-dark btn-sm" onClick={onClear}>{t.clearAll}</button>
      ) : (
        <ul className={s.tips}>{t.tips.map((tip) => <li key={tip}><Icon name="check" className="i-sm" />{tip}</li>)}</ul>
      )}
      {data.related.length ? (
        <div className={s.emptyChips}>
          <span>{t.trending}</span>
          {data.related.map((r) => (
            <Link key={r} href={shopHref(locale, {}, { q: r })} className={s.chip} prefetch={false}><Icon name="trending" className="i-xs" />{r}</Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
