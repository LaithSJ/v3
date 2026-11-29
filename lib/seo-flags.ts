/**
 * Staging switch for search engines. Kept free of "server-only" and of any import so a plain Node test can load it.
 *
 * Indexing is allowed ONLY when all three are true: NODE_ENV is "production", SITE_URL is the real domain, and SEO_NOINDEX is
 * explicitly "false". Everything else (unset, "true", typos, staging builds, localhost, `next dev`) is noindex. So forgetting the
 * flag, or copying production's SEO_NOINDEX=false to a staging box, can never expose staging to Google: the domain check fails.
 */
export const PRODUCTION_HOST = "e-giftly.com";

type Env = Record<string, string | undefined>;

export function isRealProductionDomain(env: Env): boolean {
  if (env.NODE_ENV !== "production") return false;
  try {
    return new URL(env.SITE_URL ?? "").hostname === PRODUCTION_HOST;
  } catch {
    return false;
  }
}

export function noindexFor(env: Env): boolean {
  if (!isRealProductionDomain(env)) return true;
  return env.SEO_NOINDEX !== "false";
}
