import { shopper } from "@/lib/api/shopper";
import { NextResponse, type NextRequest } from "next/server";
import { getStock } from "@/lib/api/catalog";
import { isLocale } from "@/i18n/config";

/**
 * Live stock for a product page. The browser calls this route; this server calls the v3 API
 * (which asks suppliers) with the service key. Never cached: stock changes by the minute.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const lang = request.nextUrl.searchParams.get("locale");
  try {
    const data = await getStock(slug, isLocale(lang) ? lang : "en", await shopper());
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
