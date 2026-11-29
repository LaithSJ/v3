import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getContentPage } from "@/lib/api/catalog";
import { sanitizeRichHtml } from "@/lib/sanitize";
import { SITE_PAGES, sitePage } from "@/lib/site-pages";
import { SITE_NAME, SITE_URL, alternates, jsonLd } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import s from "./Legal.module.css";

type Params = Promise<{ locale: string; page: string }>;

/** About, FAQ, privacy, refund and terms: the text is the CMS's (same as the current site), cleaned here; the frame is ours. */
export function generateStaticParams() {
  return SITE_PAGES.map((p) => ({ page: p.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ page }, locale, dict] = await Promise.all([params, getLocale(), getDictionary()]);
  const def = sitePage(page);
  if (!def) return { title: { absolute: `Not Found | ${SITE_NAME}` }, robots: { index: false } };
  const name = (dict.footer as Record<string, string>)[def.name];
  const title = fmt(dict.sitePages.metaTitle, { name });
  const description = (dict.sitePages as Record<string, string>)[def.meta];
  const path = `/site/${def.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: alternates(locale, path),
    openGraph: { title, description, url: `${SITE_URL}/${locale}${path}`, type: "article", locale: dict.meta.ogLocale, siteName: SITE_NAME },
    twitter: { card: "summary", title, description },
  };
}

/** Blocking on purpose: an unknown page or one with no text must answer a real 404 before the first byte (see the product page). The text itself is cached. */
export const instant = false;

export default async function SitePage({ params }: { params: Params }) {
  const { page } = await params;
  const def = sitePage(page);
  if (!def) notFound();
  const [locale, dict, raw] = await Promise.all([getLocale(), getDictionary(), getContentPage(def.slug)]);
  if (!raw) notFound();

  const names = dict.footer as Record<string, string>;
  const title = names[def.name];
  const html = sanitizeRichHtml(raw, new URL(SITE_URL).host);
  const crumbs = [
    { name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
    { name: title, item: `${SITE_URL}/${locale}/site/${def.slug}` },
  ];
  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })) };

  return (
    <div className={`container ${s.wrap}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{title}</b>
      </nav>
      <div className={s.layout}>
        <article className={s.article}>
          <h1>{title}</h1>
          <div className={s.prose} dangerouslySetInnerHTML={{ __html: html }} />
        </article>
        <aside className={s.aside} aria-label={dict.sitePages.moreInfo}>
          <h2>{dict.sitePages.moreInfo}</h2>
          <ul>
            {SITE_PAGES.map((p) => (
              <li key={p.slug}>
                <Link href={routes.site(locale, p.slug)} aria-current={p.slug === def.slug ? "page" : undefined}>{names[p.name]}</Link>
              </li>
            ))}
            <li><Link href={routes.contact(locale)}>{names.contact}</Link></li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
