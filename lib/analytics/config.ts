/**
 * Which analytics tools may load. Kept free of "server-only" and of browser APIs so the locale layout (server) and a plain Node test can use it.
 *
 * NOTHING loads unless ALL of these hold:
 *  - the ID is set (NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_CLARITY_ID; each tool is independent),
 *  - NEXT_PUBLIC_ANALYTICS is not "off",
 *  - the SEO staging flag says this is the real, indexable production site (lib/seo-flags.ts): a staging or local build must never send
 *    data to the production property, even if somebody copies production's IDs there.
 * NEXT_PUBLIC_ values are inlined at build time: rebuild after changing them.
 */
import { noindexFor } from "@/lib/seo-flags";

export type AnalyticsConfig = { ga: string | null; clarity: string | null };

const GA_RE = /^G-[A-Z0-9]{6,20}$/;
const CLARITY_RE = /^[a-z0-9]{6,20}$/;

/**
 * Whether the visitor's own signals (Do Not Track, Global Privacy Control) stop the tools from loading. The live site does NOT honour them,
 * so this is a decision for Laith: flip this one constant to false to match the live site.
 */
export const HONOR_PRIVACY_SIGNALS = true;

export function analyticsConfig(env: Record<string, string | undefined>): AnalyticsConfig | null {
  if ((env.NEXT_PUBLIC_ANALYTICS ?? "").trim().toLowerCase() === "off") return null;
  if (noindexFor(env)) return null;
  const ga = (env.NEXT_PUBLIC_GA_ID ?? "").trim();
  const clarity = (env.NEXT_PUBLIC_CLARITY_ID ?? "").trim();
  const cfg = { ga: GA_RE.test(ga) ? ga : null, clarity: CLARITY_RE.test(clarity) ? clarity : null };
  return cfg.ga || cfg.clarity ? cfg : null;
}
