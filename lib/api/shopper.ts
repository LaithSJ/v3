import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { readSessionToken } from "@/lib/auth/session";
import { countryOf } from "./visitor-country";

/** Who is asking the catalogue: the signed-in visitor's JWT ("" when none) and their country if the backend has a rule for it. */
export type Shopper = { token: string; country: string };

/**
 * Read it in the page/route (outside any `use cache` scope) and pass it to the catalogue fetchers. As an argument
 * it becomes part of their cache key: each signed-in visitor has their own copy (their prices), visitors in a
 * ruled country another, and everyone else shares one.
 */
export async function shopper(): Promise<Shopper> {
  // who is asking only exists at request time: say so before anything reads the clock, or Next tries to prerender this (and rejects Date.now())
  await connection();
  return { token: (await readSessionToken()) ?? "", country: await countryOf(await headers()) };
}
