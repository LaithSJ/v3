import { locale as rootLocale } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "./config";
import type en from "@/messages/en.json";

export type Dictionary = typeof en;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import("@/messages/en.json").then((m) => m.default),
  ar: () => import("@/messages/ar.json").then((m) => m.default),
};

/** Current locale from the root `[locale]` segment. 404s for anything that isn't en/ar. */
export async function getLocale(): Promise<Locale> {
  const value = await rootLocale();
  if (!isLocale(value)) notFound();
  return value;
}

/** Messages for the current request's locale. Server-only: dictionaries never ship to the browser. */
export async function getDictionary(): Promise<Dictionary> {
  return dictionaries[await getLocale()]();
}
