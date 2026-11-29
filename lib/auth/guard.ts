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

const denyWith = (status: number) => Response.json({ ok: false, code: 0, message: null, data: {} }, { status, headers: { "Cache-Control": "no-store" } });

/** Same-origin check for a state-changing request without a body (e.g. DELETE). Returns the refusal, or null when fine. */
export function guardOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  let originHost = "";
  try {
    originHost = origin ? new URL(origin).host.toLowerCase() : "";
  } catch {
    return denyWith(403);
  }
  if (!originHost || !allowedHosts(request).has(originHost)) return denyWith(403);
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return denyWith(403);
  return null;
}

/** `maxBody` (characters, and the declared bytes) defaults to the auth forms' 8 KB; a free-text form passes a larger one. */
export async function guardedJson(request: Request, maxBody = MAX_BODY): Promise<Guarded> {
  const deny = (status: number) => ({ response: denyWith(status) });
  const refused = guardOrigin(request);
  if (refused) return { response: refused };

  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return deny(415);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBody) return deny(413);
  const text = await request.text();
  if (text.length > maxBody) return deny(413);
  try {
    return { json: JSON.parse(text) };
  } catch {
    return deny(400);
  }
}
