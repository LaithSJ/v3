import Link from "next/link";
import GiftCard from "./GiftCard";
import Icon from "./Icon";
import Price from "./Price";
import { WishButton } from "./ProductActions";
import { cardStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Product } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import styles from "./ProductCard.module.css";

export type ProductLabels = {
  product: Dictionary["product"];
  cart: Pick<Dictionary["cart"], "addedTitle" | "viewCart" | "wishlistSignIn">;
  regions: Dictionary["regions"];
};

export const regionLabel = (code: string | null, regions: Dictionary["regions"]) =>
  code ? ((regions as Record<string, string>)[code] ?? code) : null;

export const toCartProduct = (p: Product) => ({
  id: p.id, slug: p.slug, name: p.name, brand: p.brand, category: p.category,
  faceValue: p.faceValue, image: p.image, region: p.region, price: p.price, priceBeforeDiscount: p.priceBeforeDiscount,
});

export default function ProductCard({ product: p, locale, t }: { product: Product; locale: Locale; t: ProductLabels }) {
  const href = routes.product(locale, p.slug);
  const region = regionLabel(p.region, t.regions);
  return (
    <article className={styles.pc} style={{ ["--glow" as string]: cardStyle(p.brand.slug, p.brand.name, p.category.slug).accent }}>
      <div className={styles.media}>
        {p.discountPercent ? <span className="pc-badge">{fmt(t.product.off, { n: p.discountPercent })}</span> : null}
        <WishButton productId={p.id} name={p.name} label={t.product.save} signInMessage={t.cart.wishlistSignIn} />
        <Link className={styles.art} href={href} tabIndex={-1} aria-hidden="true">
          <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} />
        </Link>
        <span className={styles.instant}><Icon name="zap" />{t.product.instant}</span>
      </div>
      <div className={styles.body}>
        <div className="pc-meta">
          <span className={styles.cat}>{p.category.name}</span>
          {region ? <span className="region" title={fmt(t.product.redeemableIn, { region })}><Icon name="globe" />{region}</span> : null}
        </div>
        <h3 className="pc-name"><Link href={href}>{p.name}</Link></h3>
        <div className={styles.foot}>
          <div className="price">
            <Price usd={p.price} as="b" />
            {p.priceBeforeDiscount ? <Price usd={p.priceBeforeDiscount} as="s" /> : null}
          </div>
          <Link href={href} className="add-btn" aria-label={`${t.product.view}: ${p.name}`}>
            <span>{t.product.view}</span><Icon name="arrow-right" className="flip" />
          </Link>
        </div>
      </div>
    </article>
  );
}
