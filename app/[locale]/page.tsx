import type { Metadata } from "next";
import Hero from "@/components/home/Hero";
import Trust from "@/components/home/Trust";
import Categories from "@/components/home/Categories";
import FeaturedBrands from "@/components/home/FeaturedBrands";
import BestSellers from "@/components/home/BestSellers";
import Promo from "@/components/home/Promo";
import Platforms from "@/components/home/Platforms";
import Why from "@/components/home/Why";
import Offers from "@/components/home/Offers";
import { DirectTopup, WalletAndApi } from "@/components/home/MoreWays";
import Newsletter from "@/components/home/Newsletter";
import NewArrivals from "@/components/home/NewArrivals";
import ShopYourWay from "@/components/home/ShopYourWay";
import HowItWorks from "@/components/home/HowItWorks";
import Faq from "@/components/home/Faq";
import BrandValues from "@/components/home/BrandValues";
import GlobalCards from "@/components/home/GlobalCards";
import CategoryBrands from "@/components/home/CategoryBrands";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getHome, getNavigation } from "@/lib/api/catalog";
import { OG_IMAGE, SITE_NAME, SITE_URL, SUPPORT_EMAIL, alternates, jsonLd } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/**
 * Both locales are prerendered (generateStaticParams) and indexable content must be complete in
 * the HTML, so this segment deliberately renders everything up front instead of streaming
 * placeholders behind <Suspense>.
 */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const m = dict.meta;
  return {
    title: m.homeTitle,
    description: m.homeDescription,
    keywords: m.keywords,
    alternates: alternates(locale),
    openGraph: {
      title: m.homeTitle,
      description: m.homeDescription,
      url: `${SITE_URL}/${locale}`,
      type: "website",
      locale: m.ogLocale,
      siteName: SITE_NAME,
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: m.homeTitle }],
    },
    twitter: { card: "summary_large_image", title: m.homeTitle, description: m.homeDescription, images: [OG_IMAGE] },
  };
}

function structuredData(home: Home, locale: Locale, homeCrumb: string, faq: Dictionary["faq"]) {
  const best = home.bestSellers.tabs[0]?.products ?? [];
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: SITE_URL,
      inLanguage: locale,
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/${locale}/shop?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/media/logo.webp`,
      contactPoint: [{ "@type": "ContactPoint", email: SUPPORT_EMAIL, contactType: "customer support", availableLanguage: ["English", "Arabic"] }],
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: homeCrumb, item: `${SITE_URL}/${locale}` }],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: best.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          name: p.name,
          url: `${SITE_URL}${routes.product(locale, p.slug)}`,
          ...(p.image ? { image: p.image } : {}),
          brand: { "@type": "Brand", name: p.brand.name },
          category: p.category.name,
          offers: {
            "@type": "Offer",
            price: p.price.toFixed(2),
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: `${SITE_URL}${routes.product(locale, p.slug)}`,
          },
        },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: locale,
      mainEntity: faq.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ];
}

export default async function HomePage() {
  const [locale, dict, home, nav] = await Promise.all([getLocale(), getDictionary(), getHome(), getNavigation()]);
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(home, locale, dict.meta.homeCrumb, dict.faq)) }} />
      <Hero home={home} locale={locale} dict={dict} paymentMethods={nav.paymentMethods} />
      <Trust t={dict.trust} heading={dict.a11y.trustHeading} />
      <Categories categories={home.categories} locale={locale} t={dict.categories} />
      <FeaturedBrands home={home} locale={locale} t={dict.brands} />
      <BestSellers home={home} locale={locale} dict={dict} labels={labels} />
      <BrandValues tabs={home.brandValues.tabs} locale={locale} t={dict.brandValues} labels={labels} />
      <Promo promo={home.promo} locale={locale} t={dict.promo} />
      <CategoryBrands row={home.categoryBrands[0]} locale={locale} t={dict.categoryBrands} />
      <NewArrivals products={home.newArrivals.products} locale={locale} t={dict.newArrivals} labels={labels} />
      <CategoryBrands row={home.categoryBrands[1]} locale={locale} t={dict.categoryBrands} />
      <Platforms platforms={home.platforms} locale={locale} t={dict.platforms} />
      <GlobalCards products={home.globalCards.products} locale={locale} t={dict.globalCards} labels={labels} />
      <ShopYourWay home={home} locale={locale} t={dict.shopWay} regions={dict.regions} />
      {home.categoryBrands.slice(2).map((row) => <CategoryBrands key={row.category.slug} row={row} locale={locale} t={dict.categoryBrands} />)}
      <DirectTopup brands={home.directTopup.brands} locale={locale} t={dict.topup} />
      <HowItWorks t={dict.how} />
      <Why home={home} locale={locale} t={dict.why} />
      <Offers offers={home.offers} locale={locale} t={dict.offers} labels={labels} />
      <WalletAndApi locale={locale} wallet={dict.wallet} api={dict.api} />
      <Faq locale={locale} t={dict.faq} />
      <Newsletter t={dict.newsletter} />
    </>
  );
}
