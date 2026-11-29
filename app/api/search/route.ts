import { shopper } from "@/lib/api/shopper";
import { NextResponse, type NextRequest } from "next/server";
import { searchSuggest } from "@/lib/api/catalog";
import { isLocale } from "@/i18n/config";

/**
 * Header search suggestions. The browser calls this route; this server calls the v3 API with the
 * service key, so the key never reaches the browser. Search results are not indexable content.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const lang = request.nextUrl.searchParams.get("locale");
  const locale = isLocale(lang) ? lang : "en";
  try {
    const data = await searchSuggest(q, locale, await shopper());
    return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
