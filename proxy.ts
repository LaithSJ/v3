import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { safeNext } from "@/lib/auth/next";
import { noindexFor } from "@/lib/seo-flags";
import { classify, isGone } from "@/lib/seo-gate";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES, isLocale, type Locale } from "@/i18n/config";

/**
 * Locale routing, matching the current site: every page lives under /en or /ar. A path without
 * a locale redirects to the visitor's language — saved choice (locale cookie) first, then
 * Accept-Language, else English — so Arabic visitors land on /ar.
 */
function preferredLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  for (const part of (request.headers.get("accept-language") ?? "").split(",")) {
    const lang = part.split(";")[0].trim().toLowerCase().split("-")[0];
    if (isLocale(lang)) return lang;
  }
  return DEFAULT_LOCALE;
}

/** Staging builds tell crawlers "do not index" in the header too, on every answer (pages and redirects alike). */
const NOINDEX = noindexFor(process.env);

/** Marks the proxy's own request for the styled not-found page, so that request is not answered with a 404 again. Unguessable, per process. */
const INTERNAL = crypto.randomUUID();
const notFoundHtml = new Map<string, { html: string; at: number }>();

/** The site's not-found page (header, footer, noindex) with a genuine 404 status. Rendered once per language and reused for five minutes. */
async function notFoundResponse(locale: Locale, port: string) {
  const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" };
  let entry = notFoundHtml.get(locale);
  if (!entry || Date.now() - entry.at > 5 * 60_000) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/${locale}/not-found-body`, { headers: { "x-seo-render": INTERNAL }, signal: AbortSignal.timeout(5000), cache: "no-store" });
      const html = await res.text();
      if (res.ok || res.status === 404) entry = { html, at: Date.now() };
    } catch {
      /* fall through to the plain page */
    }
    if (entry) notFoundHtml.set(locale, entry);
  }
  const html = entry?.html ?? `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>404 | Egiftly</title></head><body><h1>404</h1><p><a href="/${locale}">Egiftly</a></p></body></html>`;
  return new NextResponse(html, { status: 404, headers });
}

export async function proxy(request: NextRequest) {
  const response = await route(request);
  if (NOINDEX) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

async function route(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const current = LOCALES.find((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));

  if (!current) {
    // /EN/shop is the same page as /en/shop: one permanent hop to the lowercase address.
    const wrongCase = LOCALES.find((l) => pathname.toLowerCase() === `/${l}` || pathname.toLowerCase().startsWith(`/${l}/`));
    if (wrongCase) {
      const url = request.nextUrl.clone();
      url.pathname = `/${wrongCase}${pathname.slice(wrongCase.length + 1)}`;
      return NextResponse.redirect(url, 308);
    }
    // No language in the address: pick one (saved choice, then Accept-Language). Permanent for search engines, which consolidate on /en,
    // but marked no-store so a browser never pins an Arabic visitor to /en.
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLocale(request)}${pathname === "/" ? "" : pathname}`;
    const redirect = NextResponse.redirect(url, 308);
    redirect.headers.set("Cache-Control", "private, no-store");
    redirect.headers.set("Vary", "Accept-Language, Cookie");
    return redirect;
  }

  // Real 404 status for addresses that have no page (see lib/seo-gate.ts). A rewrite cannot change the status, so the proxy answers itself.
  if (request.headers.get("x-seo-render") !== INTERNAL) {
    const check = classify(pathname.slice(current.length + 1));
    if (check.kind === "missing" || (check.kind === "api" && (await isGone(check.path, current)))) return notFoundResponse(current, request.nextUrl.port || process.env.PORT || "3000");
  }

  // The account area (/en/account/...) is for signed-in customers: with no session cookie, go to the sign-in page and come back here afterwards
  // (`next` is checked by safeNext on the way back). Never cached, never indexed.
  // (A cookie that exists but is no longer valid is still caught by each page, which asks to sign in again.)
  if ((pathname === `/${current}/account` || pathname.startsWith(`/${current}/account/`)) && !request.cookies.get(SESSION_COOKIE)?.value) {
    const url = request.nextUrl.clone();
    const back = safeNext(`${pathname}${request.nextUrl.search}`, current);
    url.pathname = `/${current}/login`;
    url.search = back === `/${current}` ? "" : `?next=${encodeURIComponent(back)}`;
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("Cache-Control", "private, no-store");
    redirect.headers.set("X-Robots-Tag", "noindex, nofollow");
    return redirect;
  }

  // Password reset is a dialog, not a page: the address that emails and bookmarks use opens it over the home page.
  if (pathname === `/${current}/forgot-password` || pathname === `/${current}/forgot-password/`) {
    const url = request.nextUrl.clone();
    const next = safeNext(request.nextUrl.searchParams.get("next"), current);
    url.pathname = `/${current}`;
    url.search = `?auth=forgot${next === `/${current}` ? "" : `&next=${encodeURIComponent(next)}`}`;
    // permanent for search engines (the old address has no page), never cached by a browser
    const redirect = NextResponse.redirect(url, 308);
    redirect.headers.set("X-Robots-Tag", "noindex, nofollow");
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  const response = NextResponse.next();
  if (request.cookies.get(LOCALE_COOKIE)?.value !== current) {
    response.cookies.set(LOCALE_COOKIE, current, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next|api|media|icons|favicon|apple-touch-icon|site\\.webmanifest|sitemap\\.xml|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
