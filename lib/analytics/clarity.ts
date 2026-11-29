"use client";

/** Microsoft Clarity helpers. Tags are for non-personal facts only (language, kind of page): never an email, id or amount. */
export function clarityTag(key: string, value: string): void {
  try {
    if (typeof window !== "undefined" && typeof window.clarity === "function") window.clarity("set", key, value);
  } catch {
    /* ignore */
  }
}
