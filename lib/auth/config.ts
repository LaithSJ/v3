import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { authCall } from "./upstream";
import type { Locale } from "@/i18n/config";

/**
 * Rules this deployment's API applies to accounts, so the forms never guess from their own env.
 * Cached for ten minutes: these change by configuration, not by the minute.
 */
export async function getAuthConfig(locale: Locale): Promise<{ passwordResetExtraSecret: boolean }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3_600 });
  cacheTag("auth-config");
  const up = await authCall("/config", { method: "GET", locale, timeoutMs: 8_000 });
  // if the API can't be reached, assume the stricter flow: a visible extra field does no harm
  return { passwordResetExtraSecret: up.ok ? up.data.passwordResetExtraSecret === true : true };
}
