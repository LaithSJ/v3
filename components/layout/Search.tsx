"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import GiftCard from "@/components/ui/GiftCard";
import { useSite } from "@/components/providers/SiteProvider";
import { routes } from "@/lib/routes";
import { categoryIcon } from "@/lib/category-icon";
import { fmt } from "@/i18n/fmt";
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

function highlight(text: string, q: string): ReactNode {
  const word = q.trim().split(/\s+/)[0];
  if (!word) return text;
  const i = text.toLowerCase().indexOf(word.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + word.length)}</mark>
      {text.slice(i + word.length)}
    </>
  );
}

export default function Search({ t }: { t: Labels }) {
  const { locale, price } = useSite();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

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
    setOpen(true);
    if (window.innerWidth < 768) {
      setFull(true);
      document.body.style.overflow = "hidden";
    }
  };

  // "/" focuses search; clicks outside close it; the mobile tab bar can open it.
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
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("egiftly:search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("egiftly:search", onOpen);
    };
  }, [close]);

  const products = data?.products ?? [];
  const categories = data?.categories ?? [];
  const targets = [...categories.map((c) => routes.category(locale, c.slug)), ...products.map((p) => routes.product(locale, p.slug))];
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const query = q.trim();
  const optionId = (i: number) => `${listId}-o${i}`;

  return (
    <div ref={root} className={`${s.search} ${open ? s.open : ""} ${full ? s.full : ""}`}>
      <div className={s.formRow}>
        <form
          className={s.form}
          role="search"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            if (active >= 0 && targets[active]) return go(targets[active]);
            if (query) go(routes.shop(locale, { q: query }));
          }}
        >
          <Icon name="search" />
          <input
            ref={input}
            className={s.input}
            type="search"
            value={q}
            placeholder={t.placeholder}
            aria-label={t.aria}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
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
        ) : query.length >= 2 && data && !products.length && !categories.length ? (
          <div className={s.empty}>
            <b>{fmt(t.noResults, { q: query })}</b>
            <br />
            {t.hint}
          </div>
        ) : (
          <>
            {categories.length ? (
              <div className={s.group}>
                <div className={s.label}><span>{t.categories}</span></div>
                {categories.map((c, i) => (
                  <div key={c.slug} id={optionId(i)} role="option" aria-selected={active === i} className={`${s.item} ${active === i ? s.active : ""}`} onClick={() => go(routes.category(locale, c.slug))}>
                    <span className={s.srIcon}><Icon name={categoryIcon(c.slug)} className="i-sm" /></span>
                    <div className={s.text}>
                      <div className={s.name}>{c.name}</div>
                    </div>
                    <Icon name="arrow-right" className="i-sm flip" />
                  </div>
                ))}
              </div>
            ) : null}
            {products.length ? (
              <div className={s.group}>
                <div className={s.label}>
                  <span>{query.length >= 2 ? t.products : t.popular}</span>
                  {query.length >= 2 ? <span>{products.length === 1 ? t.result : fmt(t.results, { n: products.length })}</span> : null}
                </div>
                {products.map((p, j) => {
                  const i = categories.length + j;
                  const region = p.region ? ((t.regions as Record<string, string>)[p.region] ?? p.region) : null;
                  return (
                    <div key={p.id} id={optionId(i)} role="option" aria-selected={active === i} className={`${s.item} ${active === i ? s.active : ""}`} onClick={() => go(routes.product(locale, p.slug))}>
                      <div className={s.thumb}>
                        <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} seed={p.slug} />
                      </div>
                      <div className={s.text}>
                        <div className={s.name}>{query.length >= 2 ? highlight(p.name, query) : p.name}</div>
                        <div className={s.meta}>{[p.category.name, region, t.instant].filter(Boolean).join(" · ")}</div>
                      </div>
                      <div className={`${s.srPrice} tabular`}>{price(p.price)}</div>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {query.length >= 2 ? (
              <a className={s.all} href={routes.shop(locale, { q: query })} onClick={(e) => { e.preventDefault(); go(routes.shop(locale, { q: query })); }}>
                <Icon name="search" className="i-sm" />
                <span>{fmt(t.seeAll, { q: query })}</span>
                <Icon name="arrow-right" className="i-sm flip" />
              </a>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
