import "server-only";

/**
 * Checks every state-changing /api/auth request before it is read:
 *  - same origin: the Origin header must name this site (browsers always send it on POST, and a
 *    page on another site cannot forge it), and Sec-Fetch-Site, when present, must say same-origin.
 *    With the SameSite=Lax cookie this closes cross-site request forgery.
 *  - JSON only, and a small body: these forms send a few short strings.
 */
const MAX_BODY = 8 * 1024;

function allowedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  for (const h of [request.headers.get("host"), request.headers.get("x-forwarded-host")]) if (h) hosts.add(h.split(",")[0].trim().toLowerCase());
  try {
    if (process.env.SITE_URL) hosts.add(new URL(process.env.SITE_URL).host.toLowerCase());
  } catch {
    /* ignore a malformed SITE_URL */
  }
  return hosts;
}

export type Guarded = { response: Response } | { json: unknown };

export async function guardedJson(request: Request): Promise<Guarded> {
  const deny = (status: number) => ({ response: Response.json({ ok: false, code: 0, message: null, data: {} }, { status, headers: { "Cache-Control": "no-store" } }) });

  const origin = request.headers.get("origin");
  let originHost = "";
  try {
    originHost = origin ? new URL(origin).host.toLowerCase() : "";
  } catch {
    return deny(403);
  }
  if (!originHost || !allowedHosts(request).has(originHost)) return deny(403);
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return deny(403);

  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return deny(415);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return deny(413);
  const text = await request.text();
  if (text.length > MAX_BODY) return deny(413);
  try {
    return { json: JSON.parse(text) };
  } catch {
    return deny(400);
  }
}
