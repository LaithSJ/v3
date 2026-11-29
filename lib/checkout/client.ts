"use client";

import type { Locale } from "@/i18n/config";
import type { CartLine } from "@/components/providers/SiteProvider";
import type { ServerCart } from "./schemas";

/** An answer from our own /api/checkout/* (the server already filtered it). `data` is null when the call failed. */
export type CheckoutResult<T> = { status: number; ok: boolean; code: number; message: string | null; data: T | null; retryAfter: number | null };

/** Calls /api/checkout/* (same origin; the session cookie is httpOnly and never visible here). Never throws. */
export async function checkoutCall<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, locale: Locale, body?: Record<string, unknown>, base = "/api/checkout", timeoutMs = 30_000): Promise<CheckoutResult<T>> {
  try {
    const url = method === "GET" || method === "DELETE" ? `${base}${path}${path.includes("?") ? "&" : "?"}locale=${locale}` : `${base}${path}`;
    const res = await fetch(url, {
      method,
      headers: method === "POST" || method === "PUT" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" || method === "PUT" ? JSON.stringify({ locale, ...body }) : undefined,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs), // a call that never answers ends as a network failure (status 0) instead of waiting forever
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: number; message?: string | null; data?: T & { retryAfter?: number } };
    const ok = res.ok && json.ok === true;
    return {
      status: res.status,
      ok,
      code: json.code ?? 0,
      message: json.message ?? null,
      data: ok ? (json.data as T) : null,
      retryAfter: Number(res.headers.get("retry-after")) || null,
    };
  } catch {
    return { status: 0, ok: false, code: 0, message: null, data: null, retryAfter: null };
  }
}

/** The purchasable lines of the server cart as the browser cart keeps them (prices are the API's, USD). */
export function toCartLines(cart: ServerCart): CartLine[] {
  const lines: CartLine[] = [];
  for (const l of cart.items) {
    if (!l.available || !l.slug || !l.name || !l.brand || !l.category || l.unitPrice === undefined) continue;
    lines.push({
      id: l.denominationId,
      slug: l.slug,
      name: l.name,
      brand: l.brand,
      category: l.category,
      faceValue: l.faceValue ?? null,
      image: l.image ?? null,
      region: l.region ?? null,
      price: l.unitPrice,
      priceBeforeDiscount: l.unitPriceBeforeDiscount ?? null,
      qty: l.quantity,
    });
  }
  return lines;
}

/** Order-independent fingerprint of a cart (product and quantity only), to tell whether browser and server agree. */
export const cartSignature = (lines: { id: number; qty: number }[]): string =>
  [...lines].sort((a, b) => a.id - b.id).map((l) => `${l.id}:${l.qty}`).join(",");

export const cartPayload = (lines: CartLine[]) => lines.map((l) => ({ denominationId: l.id, quantity: Math.min(500, Math.max(1, l.qty)) }));
