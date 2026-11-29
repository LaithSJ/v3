import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { cardStyle } from "@/lib/card-art/style";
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
        <div className={s.topupCopy}>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 className="sec-title" id="topup-title">{t.title}</h2>
          <p>{t.body}</p>
          <ul className={s.topupChips}>
            <li><Icon name="zap" className="i-sm" />{t.chipInstant}</li>
            <li><Icon name="check" className="i-sm" />{t.chipNoCodes}</li>
            <li><Icon name="shield" className="i-sm" />{t.chipSecure}</li>
          </ul>
        </div>
        <div className={s.topupBrands}>
          {brands.map((b) => (
            <Link key={b.slug} href={routes.directBrand(locale, b.slug)} className={s.topupTile} style={{ ["--tint" as string]: cardStyle(b.slug, b.name).accent }}>
              <span className={s.topupArt}><GiftCard brandSlug={b.slug} brandName={b.name} image={b.image} /></span>
              <span className={s.topupFoot}>
                <b>{fmt(t.cta, { name: b.name })}</b>
                <span className={s.topupGo}><Icon name="arrow-right" className="i-sm flip" /></span>
              </span>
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
