import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import { itemLabel } from "@/lib/topup/label";
import type { OrdersPage } from "@/lib/topup/schemas";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Direct.module.css";

/** The customer's top-ups, newest first. Server-rendered; paging is by `?page=`. */
export default function OrdersList({ page, locale, t, status }: { page: OrdersPage; locale: Locale; t: Dictionary["direct"]["list"]; status: Dictionary["direct"]["order"]["status"] }) {
  const nf = new Intl.NumberFormat(intlLocale(locale));
  const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "");
  if (!page.items.length) {
    return (
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="zap" className="i-lg" /></span>
        <b>{t.empty}</b>
        <Link href={routes.direct(locale)} className="btn btn-primary btn-sm">{t.emptyCta}</Link>
      </div>
    );
  }
  const href = (n: number) => `${routes.topups(locale)}?page=${n}`;
  return (
    <>
      <ul className={s.rows}>
        {page.items.map((o) => (
          <li key={o.number}>
            <Link href={routes.directOrder(locale, o.number)} className={s.row} aria-label={`${t.view}: ${o.brand?.name ?? ""} ${o.name ?? ""}`}>
              <span className={s.rowArt}>
                <span>{o.brand ? <GiftCard brandSlug={o.brand.slug} brandName={o.brand.name} image={o.brand.image} seed={o.number} /> : null}</span>
              </span>
              <span className={s.rowMain}>
                <b>{o.brand?.name ?? o.name}</b>
                <small>{o.name && o.brand ? `${itemLabel({ name: o.name, faceValue: null, faceUnit: null }, nf)} · ` : ""}{when(o.createdAt)}</small>
                <small dir="ltr">{o.number}</small>
              </span>
              <span className={s.rowEnd}>
                <span>{formatPrice(o.price, USD, locale)}</span>
                <span className={`${s.badge} ${s[o.status]}`}>{status[o.status]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {page.pages > 1 ? (
        <nav className={s.pager} aria-label={t.page.replace("{n}", String(page.page)).replace("{total}", String(page.pages))}>
          {page.page > 1 ? <Link href={href(page.page - 1)} className="btn btn-ghost btn-sm" rel="prev">{t.prev}</Link> : <span />}
          <span>{fmt(t.page, { n: page.page, total: page.pages })}</span>
          {page.page < page.pages ? <Link href={href(page.page + 1)} className="btn btn-ghost btn-sm" rel="next">{t.next}</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
