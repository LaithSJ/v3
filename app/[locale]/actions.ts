"use server";

import { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import { shopper } from "@/lib/api/shopper";
import { isLocale } from "@/i18n/config";

const emailSchema = z.string().trim().toLowerCase().email().max(191);

export type SubscribeResult = { ok: true } | { ok: false; reason: "invalid" | "error" };

/** Newsletter sign-up. Runs on the server so the API key never reaches the browser. */
export async function subscribe(email: string, locale: string): Promise<SubscribeResult> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  try {
    await apiFetch("/newsletter", z.unknown(), { locale: isLocale(locale) ? locale : "en", method: "POST", body: { email: parsed.data }, ...(await shopper()) });
    return { ok: true };
  } catch {
    return { ok: false, reason: "error" };
  }
}
