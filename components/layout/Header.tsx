import Image from "next/image";
import Link from "next/link";
import HeaderShell from "./HeaderShell";
import Search from "./Search";
import AccountButton from "./AccountButton";
import BrandMark from "@/components/ui/BrandMark";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import { regionLabel } from "@/components/ui/ProductCard";
import { categoryIcon } from "@/lib/category-icon";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Navigation, NavCategory, Product } from "@/lib/api/schemas";
import s from "./Header.module.css";

const VALUE_RANGES = ["0-10", "10-25", "25-50", "50-"];

function Swatch({ slug, name, category, image }: { slug: string; name: string; category?: string; image?: string | null }) {
  return <BrandMark slug={slug} name={name} category={category} image={image} box={36} swatchClass={s.sw} />;
}

/**
 * The mega menu's right-hand panel: a 2 x 2 grid of popular cards, each with its price, and a link to the whole category.
 * Each tile is the card's own picture and goes to its page; the name is there for screen readers and as a tooltip.
 */
function Mosaic({ products, href, label, locale, dict }: { products: Product[]; href: string; label: string; locale: Locale; dict: Dictionary }) {
  return (
    <div className={s.mosaic}>
      <h4>{dict.header.popularNow}</h4>
      <div className={s.tiles}>
        {products.slice(0, 4).map((p) => (
          <Link key={p.id} href={routes.product(locale, p.slug)} className={s.tile} title={p.name} aria-label={`${fmt(dict.header.viewProduct, { name: p.name })}, ${p.discountPercent ? fmt(dict.header.save, { n: p.discountPercent }) : ""}`.replace(/, $/, "")}>
            <span className={s.tileArt} aria-hidden="true">
              <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} />
            </span>
            <span className={s.tilePrice}><Price usd={p.price} /></span>
            {p.discountPercent ? <span className={s.tileOff}>{fmt(dict.header.save, { n: p.discountPercent })}</span> : null}
          </Link>
        ))}
      </div>
      <Link href={href} className={s.mosaicAll}><span>{label}</span><Icon name="arrow-right" className="i-sm flip" /></Link>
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
  // one popular card from each category, so the "all" menu shows the range
  const popular = nav.categories.map((c) => c.featured).filter((p): p is Product => !!p).slice(0, 4);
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
              <Link href={routes.brand(locale, b.categorySlug, b.slug)}><Swatch slug={b.slug} name={b.name} category={b.categorySlug} image={b.image} />{b.name}</Link>
            </li>
          ))}
        </ul>
      </div>
      <RegionColumn nav={nav} locale={locale} dict={dict} />
      {popular.length ? <Mosaic products={popular} href={routes.shop(locale)} label={dict.header.allCategories} locale={locale} dict={dict} /> : <div />}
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
              <Link href={routes.brand(locale, c.slug, b.slug)}><Swatch slug={b.slug} name={b.name} category={c.slug} image={b.image} />{b.name}</Link>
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
      {(c.popular.length ? c.popular : c.featured ? [c.featured] : []).length ? <Mosaic products={c.popular.length ? c.popular : [c.featured!]} href={routes.category(locale, c.slug)} label={fmt(dict.header.shopAllIn, { name: c.name })} locale={locale} dict={dict} /> : <div />}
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
        anyAmount: dict.range.crumb,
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
            addFunds: dict.wallet.fund.addFunds,
            orders: dict.account.orders.crumb,
            topups: dict.direct.list.crumb,
            security: dict.security.crumb,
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
