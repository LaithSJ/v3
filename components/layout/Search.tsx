"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import BrandMark from "@/components/ui/BrandMark";
import GiftCard from "@/components/ui/GiftCard";
import { useSite } from "@/components/providers/SiteProvider";
import { routes } from "@/lib/routes";
import { shopHref } from "@/lib/shop";
import { categoryIcon } from "@/lib/category-icon";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale } from "@/i18n/config";
import type { SearchResult } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Header.module.css";

type Labels = Dictionary["search"] & {
  placeholder: string;
  button: string;
  cancel: string;
  aria: string;
  products: string;
  regions: Dictionary["regions"];
};

const RECENT_KEY = "egiftly_recent_searches";

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(q: string) {
  try {
    const list = readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase());
    localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...list].slice(0, 6)));
  } catch {
    /* storage unavailable: recent searches are a convenience */
  }
}

/** Mark every query word (2+ letters) in the text. */
function highlight(text: string, q: string): ReactNode {
  const words = q.trim().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return text;
  const re = new RegExp(`(${words.join("|")})`, "ig");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

type Target = { href: string; save?: string };

export default function Search({ t }: { t: Labels }) {
  const { locale, price } = useSite();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const nf = new Intl.NumberFormat(intlLocale(locale));

  // Debounced fetch through our own route handler (the API key stays on the server).
  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?locale=${locale}&q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        setData((await res.json()) as SearchResult);
        setFailed(false);
        setActive(-1);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFailed(true);
      }
    }, q.trim().length < 2 ? 0 : 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, open, locale]);

  const close = useCallback(() => {
    setOpen(false);
    setFull(false);
    document.body.style.overflow = "";
    input.current?.blur();
  }, []);

  const onFocus = () => {
    setRecent(readRecent());
    setOpen(true);
    window.dispatchEvent(new Event("egiftly:search-opened"));
    if (window.innerWidth < 768) {
      setFull(true);
      document.body.style.overflow = "hidden";
    }
  };

  // "/" focuses search; clicks outside close it; the tab bar opens it; /shop sets its query.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (e.key === "/" && tag !== "input" && tag !== "textarea") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close();
    };
    const onOpen = () => {
      window.scrollTo({ top: 0 });
      input.current?.focus();
    };
    const onQuery = (e: Event) => setQ((e as CustomEvent<string>).detail ?? "");
    const onMega = () => close();
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("egiftly:search", onOpen);
    window.addEventListener("egiftly:query", onQuery);
    window.addEventListener("egiftly:mega-opened", onMega);
    return () => {
      window.removeEventListener("egiftly:mega-opened", onMega);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("egiftly:search", onOpen);
      window.removeEventListener("egiftly:query", onQuery);
    };
  }, [close]);

  const query = q.trim();
  const typing = query.length >= 2;
  const products = data?.products ?? [];
  const categories = typing ? data?.categories ?? [] : [];
  const brands = typing ? data?.brands ?? [] : [];
  const searchHref = (term: string) => shopHref(locale, {}, { q: term });

  // keyboard order: brands, categories, products
  const targets: Target[] = [
    ...brands.map((b) => ({ href: routes.brand(locale, b.categorySlug, b.slug) })),
    ...categories.map((c) => ({ href: routes.category(locale, c.slug) })),
    ...products.map((p) => ({ href: routes.product(locale, p.slug), save: typing ? query : undefined })),
  ];
  const go = (target: Target) => {
    if (target.save) saveRecent(target.save);
    close();
    router.push(target.href);
  };
  const search = (term: string) => {
    const v = term.trim();
    if (!v) return;
    saveRecent(v);
    setQ(v);
    go({ href: searchHref(v) });
  };
  const clearRecent = () => {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      /* ignore */
    }
    setRecent([]);
  };
  const optionId = (i: number) => `${listId}-o${i}`;
  const option = (i: number) => ({ id: optionId(i), role: "option" as const, "aria-selected": active === i, className: `${s.item} ${active === i ? s.active : ""}`, onClick: () => go(targets[i]) });

  return (
    <div ref={root} className={`${s.search} ${open ? s.open : ""} ${full ? s.full : ""}`}>
      <div className={s.formRow}>
        <form
          className={s.form}
          role="search"
          autoComplete="off"
          action={`/${locale}/shop`}
          onSubmit={(e) => {
            e.preventDefault();
            if (active >= 0 && targets[active]) return go(targets[active]);
            search(query);
          }}
        >
          <Icon name="search" />
          <input
            ref={input}
            className={s.input}
            type="search"
            name="q"
            value={q}
            placeholder={t.placeholder}
            aria-label={t.aria}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            enterKeyHint="search"
            onFocus={onFocus}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && targets.length) {
                e.preventDefault();
                setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + targets.length) % targets.length);
              }
            }}
          />
          <span className={s.kbd} aria-hidden="true">/</span>
          <button className={s.submit} type="submit">{t.button}</button>
        </form>
        <button className={s.cancel} type="button" onClick={close}>{t.cancel}</button>
      </div>

      <div className={s.panel} id={listId} role="listbox" aria-label={t.aria} onMouseDown={(e) => e.preventDefault()}>
        {failed ? (
          <div className={s.empty}>{t.error}</div>
        ) : !typing ? (
          <>
            {recent.length ? (
              <div className={s.group}>
                <div className={s.label}>
                  <span>{t.recent}</span>
                  <button type="button" className={s.clear} onClick={clearRecent}>{t.clearRecent}</button>
                </div>
                <div className={s.chips}>
                  {recent.map((r) => <button key={r} type="button" className={s.chip} onClick={() => search(r)}><Icon name="clock" className="i-xs" />{r}</button>)}
                </div>
              </div>
            ) : null}
            {data?.trending.length ? (
              <div className={s.group}>
                <div className={s.label}><span>{t.trending}</span></div>
                <div className={s.chips}>
                  {data.trending.map((b) => <button key={b.slug} type="button" className={s.chip} onClick={() => search(b.name)}><Icon name="trending" className="i-xs" />{b.name}</button>)}
                </div>
              </div>
            ) : null}
            {products.length ? (
              <div className={s.group}>
                <div className={s.label}><span>{t.popular}</span></div>
                {products.map((p, j) => <ProductRow key={p.id} p={p} q="" t={t} price={price} {...option(brands.length + categories.length + j)} />)}
              </div>
            ) : null}
          </>
        ) : data && !data.total && !categories.length ? (
          <div className={s.empty}>
            <b>{fmt(t.noResults, { q: query })}</b>
            <br />
            {t.hint}
          </div>
        ) : (
          <>
            {data?.corrected ? (
              <div className={s.corrected}><Icon name="info" className="i-sm" />{fmt(t.showingFor, { q: data.corrected })}</div>
            ) : null}
            {brands.length ? (
              <div className={s.group}>
                <div className={s.label}><span>{t.brands}</span></div>
                {brands.map((b, i) => (
                  <div key={b.slug} {...option(i)}>
                    <BrandMark slug={b.slug} name={b.name} category={b.categorySlug} image={b.image} box={56} swatchClass={s.brandSw} />
                    <div className={s.text}>
                      <div className={s.name}>{highlight(b.name, data?.corrected ?? query)}</div>
                      <div className={s.meta}>{fmtCount(t.cards, b.count, locale, nf.format(b.count))}</div>
                    </div>
                    <Icon name="arrow-right" className="i-sm flip" />
                  </div>
                ))}
              </div>
            ) : null}
            {categories.length ? (
              <div className={s.group}>
                <div className={s.label}><span>{t.categories}</span></div>
                {categories.map((c, j) => (
                  <div key={c.slug} {...option(brands.length + j)}>
                    <span className={s.srIcon}><Icon name={categoryIcon(c.slug)} className="i-sm" /></span>
                    <div className={s.text}><div className={s.name}>{c.name}</div></div>
                    <Icon name="arrow-right" className="i-sm flip" />
                  </div>
                ))}
              </div>
            ) : null}
            {products.length ? (
              <div className={s.group}>
                <div className={s.label}>
                  <span>{t.products}</span>
                  <span>{data && data.total === 1 ? t.result : fmt(t.results, { n: nf.format(data?.total ?? products.length) })}</span>
                </div>
                {products.map((p, j) => <ProductRow key={p.id} p={p} q={data?.corrected ?? query} t={t} price={price} {...option(brands.length + categories.length + j)} />)}
              </div>
            ) : null}
            <a className={s.all} href={searchHref(query)} onClick={(e) => { e.preventDefault(); search(query); }}>
              <Icon name="search" className="i-sm" />
              <span>{data?.total ? fmt(t.seeAllN, { n: nf.format(data.total), q: query }) : fmt(t.seeAll, { q: query })}</span>
              <Icon name="arrow-right" className="i-sm flip" />
            </a>
          </>
        )}
      </div>
    </div>
  );
}

function ProductRow({ p, q, t, price, ...opt }: { p: SearchResult["products"][number]; q: string; t: Labels; price: (usd: number) => string } & React.HTMLAttributes<HTMLDivElement>) {
  const region = p.region ? ((t.regions as Record<string, string>)[p.region] ?? p.region) : null;
  return (
    <div {...opt}>
      <div className={s.thumb}>
        <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} />
      </div>
      <div className={s.text}>
        <div className={s.name}>{q ? highlight(p.name, q) : p.name}</div>
        <div className={s.meta}>{[p.category.name, region, t.instant].filter(Boolean).join(" · ")}</div>
      </div>
      <div className={`${s.srPrice} tabular`}>{price(p.price)}</div>
    </div>
  );
}
