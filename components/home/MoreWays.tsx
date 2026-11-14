import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/** Direct top-up (charged to a player ID), kept from the current homepage. */
export function DirectTopup({ brands, locale, t }: { brands: Home["directTopup"]["brands"]; locale: Locale; t: Dictionary["topup"] }) {
  if (!brands.length) return null;
  return (
    <section className="section container" id="topup" aria-labelledby="topup-title">
      <div className={s.topup}>
        <div>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 className="sec-title" id="topup-title">{t.title}</h2>
          <p>{t.body}</p>
        </div>
        <div className={s.topupBrands}>
          {brands.map((b) => (
            <Link key={b.slug} href={routes.brand(locale, b.categorySlug, b.slug)} className={s.topupTile}>
              <GiftCard brandSlug={b.slug} brandName={b.name} />
              <b><span>{fmt(t.cta, { name: b.name })}</span><Icon name="arrow-right" className="i-sm flip" /></b>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Wallet promo and the API / bulk banner, kept from the current homepage. */
export function WalletAndApi({ locale, wallet, api }: { locale: Locale; wallet: Dictionary["wallet"]; api: Dictionary["api"] }) {
  return (
    <section className="section container" aria-label={`${wallet.title}. ${api.title}`}>
      <div className={s.duo}>
        <div className={s.walletCard}>
          <span className={s.walletIc}><Icon name="card" /></span>
          <div className="eyebrow">{wallet.eyebrow}</div>
          <h2>{wallet.title}</h2>
          <p>{wallet.body}</p>
          <div className={s.blockCtas}><Link href={routes.wallet(locale)} className="btn btn-dark">{wallet.cta}<Icon name="arrow-right" className="flip" /></Link></div>
        </div>
        <div className={s.apiCard}>
          <div className="eyebrow">{api.eyebrow}</div>
          <h2>{api.title}</h2>
          <p>{api.body}</p>
          <ul className={s.features}>
            {api.features.map((f) => <li key={f}><Icon name="check" />{f}</li>)}
          </ul>
          <div className={s.blockCtas}>
            <Link href={routes.site(locale, "documentation")} className="btn btn-light">{api.cta}</Link>
            <Link href={routes.site(locale, "bulk")} className={`btn ${s.ghostDark}`}>{api.cta2}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
