import Image from "next/image";
import Link from "next/link";
import HeaderShell from "./HeaderShell";
import Search from "./Search";
import AccountButton from "./AccountButton";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import { AddToCartButton } from "@/components/ui/ProductActions";
import { toCartProduct, regionLabel } from "@/components/ui/ProductCard";
import { cardStyle } from "@/lib/card-art/style";
import { categoryIcon } from "@/lib/category-icon";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Navigation, NavCategory, Product } from "@/lib/api/schemas";
import s from "./Header.module.css";

const VALUE_RANGES = ["0-10", "10-25", "25-50", "50-"];

function Swatch({ slug, name, category }: { slug: string; name: string; category?: string }) {
  return <span className={s.sw} style={{ background: cardStyle(slug, name, category).background }} aria-hidden="true" />;
}

function Feature({ product: p, locale, dict }: { product: Product; locale: Locale; dict: Dictionary }) {
  const region = regionLabel(p.region, dict.regions);
  return (
    <div className={s.feature}>
      <div><GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} seed={p.slug} /></div>
      <div>
        <span className={s.tag}>{p.discountPercent ? fmt(dict.header.save, { n: p.discountPercent }) : dict.header.trending}</span>
        <h5><Link href={routes.product(locale, p.slug)}>{p.name}</Link></h5>
        <p>{region ? `${region} · ` : ""}<Price usd={p.price} /></p>
        <AddToCartButton
          className="btn btn-dark btn-sm"
          compact
          product={toCartProduct(p)}
          labels={{ add: dict.product.addToCart, added: dict.product.added, addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart }}
        />
      </div>
    </div>
  );
}

function RegionColumn({ nav, locale, dict }: { nav: Navigation; locale: Locale; dict: Dictionary }) {
  return (
    <div>
      <h4>{dict.header.region}</h4>
      <ul className={s.megaList}>
        {nav.regions.map((r) => (
          <li key={r.code}>
            <Link href={routes.shop(locale, { region: r.code })}><Icon name="globe" className="i-xs" />{regionLabel(r.code, dict.regions)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AllPanel({ nav, locale, dict }: { nav: Navigation; locale: Locale; dict: Dictionary }) {
  const featured = nav.categories.find((c) => c.featured)?.featured;
  return (
    <>
      <div>
        <h4>{dict.header.categories}</h4>
        <ul className={s.megaList}>
          {nav.categories.map((c) => (
            <li key={c.slug}>
              <Link href={routes.category(locale, c.slug)}>
                <span className={s.ic}><Icon name={categoryIcon(c.slug)} className="i-sm" /></span>
                {c.name}
                <span className={s.cnt}>{formatCount(c.productCount, locale)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h4>{dict.header.topBrands}</h4>
        <ul className={s.megaList}>
          {nav.topBrands.map((b) => (
            <li key={b.slug}>
              <Link href={routes.brand(locale, b.categorySlug, b.slug)}><Swatch slug={b.slug} name={b.name} category={b.categorySlug} />{b.name}</Link>
            </li>
          ))}
        </ul>
      </div>
      <RegionColumn nav={nav} locale={locale} dict={dict} />
      {featured ? <Feature product={featured} locale={locale} dict={dict} /> : <div />}
    </>
  );
}

function CategoryPanel({ category: c, nav, locale, dict }: { category: NavCategory; nav: Navigation; locale: Locale; dict: Dictionary }) {
  return (
    <>
      <div>
        <h4>{dict.header.popularBrands}</h4>
        <ul className={s.megaList}>
          {c.brands.map((b) => (
            <li key={b.slug}>
              <Link href={routes.brand(locale, c.slug, b.slug)}><Swatch slug={b.slug} name={b.name} category={c.slug} />{b.name}</Link>
            </li>
          ))}
          <li>
            <Link href={routes.category(locale, c.slug)} className={s.viewAll}>{dict.header.viewAll}<Icon name="arrow-right" className="i-xs flip" /></Link>
          </li>
        </ul>
      </div>
      <div>
        <h4>{dict.header.shopByValue}</h4>
        <ul className={s.megaList}>
          {dict.header.values.map((label, i) => (
            <li key={label}><Link href={routes.shop(locale, { category: c.slug, price: VALUE_RANGES[i] })}>{label}</Link></li>
          ))}
        </ul>
      </div>
      <RegionColumn nav={nav} locale={locale} dict={dict} />
      {c.featured ? <Feature product={c.featured} locale={locale} dict={dict} /> : <div />}
    </>
  );
}

export default function Header({ locale, dict, nav }: { locale: Locale; dict: Dictionary; nav: Navigation }) {
  const panels: Record<string, React.ReactNode> = { all: <AllPanel nav={nav} locale={locale} dict={dict} /> };
  for (const c of nav.categories) panels[c.slug] = <CategoryPanel category={c} nav={nav} locale={locale} dict={dict} />;

  return (
    <HeaderShell
      t={{
        menu: dict.a11y.openMenu,
        allCategories: dict.header.allCategories,
        hello: dict.header.hello,
        account: dict.header.account,
        wishlist: dict.a11y.wishlist,
        wishlistSignIn: dict.cart.wishlistSignIn,
        cart: dict.a11y.cart,
        languageTitle: dict.language.title,
        languages: { en: dict.language.en, ar: dict.language.ar },
        currencyTitle: dict.currency.title,
        currencyNames: dict.currency.names,
        currencyNote: dict.currency.note,
        navLabel: dict.a11y.primaryNav,
        navAside: dict.header.navAside,
        bestSellers: dict.header.bestSellers,
        topup: dict.header.topup,
        more: dict.header.more,
      }}
      logo={
        <Link className={s.logo} href={routes.home(locale)} aria-label={dict.a11y.home}>
          <Image src="/media/logo-tight.webp" alt="" width={535} height={178} priority sizes="120px" />
        </Link>
      }
      search={
        <Search
          t={{
            ...dict.search,
            placeholder: dict.header.searchPlaceholder,
            button: dict.header.searchButton,
            cancel: dict.header.cancel,
            aria: dict.a11y.search,
            regions: dict.regions,
          }}
        />
      }
      accountSlot={
        <AccountButton
          locale={locale}
          t={{
            hello: dict.header.hello,
            account: dict.header.account,
            menu: dict.auth.account.menu,
            greeting: dict.auth.account.hello,
            balance: dict.auth.account.balance,
            signOut: dict.auth.account.signOut,
            signedOut: dict.auth.account.signedOut,
          }}
        />
      }
      categories={nav.categories.map((c) => ({ slug: c.slug, name: c.name }))}
      panels={panels}
    />
  );
}
