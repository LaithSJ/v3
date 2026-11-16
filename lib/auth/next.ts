import type { Locale } from "@/i18n/config";

/**
 * Where to go after signing in. The `next` query value comes from the address bar, so it is untrusted:
 * only a path inside this site's own locale is accepted (no other host, no `//`, no backslashes, no
 * scheme), and never one of the auth pages themselves (that would loop). Anything else goes home.
 */
const PATH = /^\/(en|ar)(\/[A-Za-z0-9\-._~%!$&'()*+,;=:@/]*)?(\?[A-Za-z0-9\-._~%!$&'()*+,;=:@/?]*)?$/;
const AUTH_PAGES = /^\/(en|ar)\/(login|register|forgot-password)(\/|\?|$)/;

export function safeNext(raw: string | null | undefined, locale: Locale): string {
  const home = `/${locale}`;
  if (!raw || raw.length > 300 || raw.includes("//") || raw.includes("\\") || raw.includes("..")) return home;
  if (!PATH.test(raw) || AUTH_PAGES.test(raw)) return home;
  return raw;
}
