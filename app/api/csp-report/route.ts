/**
 * Where the browser sends Content-Security-Policy violation reports (see next.config.ts). Takes only a small JSON body, keeps
 * the few fields that say what was blocked where, and answers 204 to everything: it is public, so it never reflects input,
 * and it logs at most 60 lines a minute so it cannot be used to flood the logs.
 */
const MAX_BODY = 16 * 1024;
let windowStart = 0;
let seen = 0;

export async function POST(request: Request) {
  const now = Date.now();
  if (now - windowStart > 60_000) [windowStart, seen] = [now, 0];
  if (seen++ >= 60) return new Response(null, { status: 204 });

  const type = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!type.includes("json") || Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(null, { status: 204 });
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return new Response(null, { status: 204 });
    const raw = JSON.parse(text) as unknown;
    const first = Array.isArray(raw) ? raw[0] : raw;
    const r = ((first as { body?: unknown; "csp-report"?: unknown })?.body ?? (first as { "csp-report"?: unknown })?.["csp-report"] ?? first) as Record<string, unknown>;
    const pick = (...keys: string[]) => {
      for (const k of keys) if (typeof r?.[k] === "string") return String(r[k]).slice(0, 200);
      return "";
    };
    console.warn("[csp]", JSON.stringify({
      directive: pick("effectiveDirective", "effective-directive", "violated-directive"),
      blocked: pick("blockedURL", "blocked-uri"),
      page: pick("documentURL", "document-uri"),
    }));
  } catch {
    /* not a report: ignore */
  }
  return new Response(null, { status: 204 });
}
