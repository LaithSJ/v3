import { shopper } from "@/lib/api/shopper";
import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight, IBM_Plex_Sans_Arabic } from "next/font/google";
import { LOCALES, dirOf } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getNavigation } from "@/lib/api/catalog";
import { SITE_URL, SITE_NAME, robotsMeta } from "@/lib/seo";
import { SiteProvider } from "@/components/providers/SiteProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { CartSyncProvider } from "@/components/providers/CartSync";
import { WishlistProvider } from "@/components/providers/WishlistProvider";
import { AuthModalProvider } from "@/components/auth/AuthModalProvider";
import { getAuthConfig } from "@/lib/auth/config";
import SiteChrome from "@/components/layout/SiteChrome";
import Analytics from "@/components/analytics/Analytics";
import { analyticsConfig } from "@/lib/analytics/config";
import "../globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap" });
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "600"],
  variable: "--font-plex-arabic",
  display: "swap",
});

/**
 * Both locales are prerendered (generateStaticParams) and indexable content must be complete in
 * the HTML, so this segment deliberately renders everything up front instead of streaming
 * placeholders behind <Suspense>.
 */
export const instant = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export const viewport: Viewport = { themeColor: "#0B1530", width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  robots: robotsMeta(true),
  manifest: "/site.webmanifest",
  icons: {
    icon: [{ url: "/favicon.ico" }, { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" }],
    apple: { url: "/apple-touch-icon.png" },
  },
  formatDetection: { telephone: false },
};

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const [dict, nav, authConfig] = await Promise.all([getDictionary(), shopper().then(getNavigation), getAuthConfig(locale)]);

  // Read here, on the server, so a staging build never even ships the tag (see lib/analytics/config.ts).
  const analytics = analyticsConfig(process.env);

  return (
    <html lang={locale} dir={dirOf(locale)} data-analytics={analytics?.ga ? "ga" : undefined} data-scroll-behavior="smooth" className={`${inter.variable} ${interTight.variable} ${plexArabic.variable}`}>
      <body>
        <a className="skip-link" href="#main">{dict.a11y.skip}</a>
        <SiteProvider locale={locale} currencies={nav.currencies}>
          <AuthProvider locale={locale}>
            <CartSyncProvider locale={locale}>
              <WishlistProvider locale={locale} t={dict.wishlist}>
                <AuthModalProvider locale={locale} t={dict.auth} extraSecret={authConfig.passwordResetExtraSecret}>
                  <SiteChrome locale={locale} dict={dict} nav={nav}>
                    {children}
                  </SiteChrome>
                </AuthModalProvider>
              </WishlistProvider>
            </CartSyncProvider>
          </AuthProvider>
        </SiteProvider>
        {analytics ? <Analytics config={analytics} locale={locale} /> : null}
      </body>
    </html>
  );
}
