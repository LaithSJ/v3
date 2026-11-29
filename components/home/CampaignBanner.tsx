import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import { AddToCartButton } from "@/components/ui/ProductActions";
import { regionLabel, toCartProduct } from "@/components/ui/ProductCard";
import Countdown from "./Countdown";
import { cardFace, cardStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Home } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

type Copy = Dictionary["campaigns"]["gta6"];

/**
 * Launch campaign banner (API home.campaign, config website.campaign). The copy comes from
 * messages campaigns.<key>; products are the campaign brand's best sellers with live prices.
 * Art is CSS only: no game logos or key art.
 */
export default function CampaignBanner({ campaign, locale, dict }: { campaign: Home["campaign"]; locale: Locale; dict: Dictionary }) {
  const copy = campaign ? (dict.campaigns as Record<string, Copy | undefined>)[campaign.key] : undefined;
  if (!campaign || !copy || !campaign.products.length) return null;

  const t = dict.campaign;
  const out = campaign.released || !campaign.releaseAt;
  const date = campaign.releaseAt
    ? new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", timeZone: "Asia/Riyadh" }).format(new Date(campaign.releaseAt))
    : "";
  const brand = campaign.brand;

  return (
    <section className="section container" id="campaign" aria-labelledby="cmp-title">
      <div className={s.cmp}>
        <div className={s.cmpArt} aria-hidden="true"><span className={s.cmpSun} /><span className={s.cmpGrid} /></div>

        <div className={s.cmpCopy}>
          <span className={s.cmpEyebrow}><span className={s.cmpDot} />{out ? copy.eyebrowOut : fmt(copy.eyebrowSoon, { date })}</span>
          <h2 id="cmp-title" className={s.cmpTitle}>
            {out ? copy.titleOut : copy.titleSoon}
            <span>{out ? copy.accentOut : copy.accentSoon}</span>
          </h2>
          <p className={s.cmpBody}>{out ? copy.bodyOut : copy.bodySoon}</p>
          {!out && campaign.releaseAt ? (
            <Countdown endsAt={campaign.releaseAt} labels={{ label: t.countdown, days: t.days, hrs: t.hrs, min: t.min, sec: t.sec }} />
          ) : null}
          <Link href={routes.brand(locale, brand.categorySlug, brand.slug)} className={`btn btn-primary ${s.cmpCta}`}>
            {copy.cta}<Icon name="arrow-right" className="flip" />
          </Link>
        </div>

        <div className={s.cmpPicks}>
          <h3>{t.picksTitle}</h3>
          <p>{t.picksNote}</p>
          <ul>
            {campaign.products.map((p) => (
              <li key={p.id} className={s.cmpPick}>
                <div className={s.cmpPickArt}><GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} /></div>
                <div className={s.cmpPickTxt}>
                  <b className="tabular">{cardFace(p.faceValue, cardStyle(p.brand.slug, p.brand.name, p.category.slug)).value || p.name}</b>
                  <span><Icon name="globe" className="i-xs" />{regionLabel(p.region, dict.regions) ?? p.brand.name}</span>
                </div>
                <Price usd={p.price} as="b" className={s.cmpPrice} />
                <AddToCartButton
                  product={toCartProduct(p)}
                  labels={{ add: t.add, added: t.added, addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart }}
                  className={s.cmpAdd}
                  compact
                />
              </li>
            ))}
          </ul>
        </div>

        <p className={s.cmpLegal}>{copy.legal}</p>
      </div>
    </section>
  );
}
