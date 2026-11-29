"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { checkoutCall } from "@/lib/checkout/client";
import { WISHLIST_FULL, type FavoriteChange, type Favorites } from "@/lib/favorites/schemas";
import type { Product } from "@/lib/api/schemas";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import { useAuth } from "./AuthProvider";
import { useSite } from "./SiteProvider";

export type WishlistLabels = { added: string; removed: string; full: string; error: string; view: string };

type Status = "idle" | "loading" | "ready" | "error";

type Ctx = {
  /** Saved product ids; empty until the account's list has been read (see `status`). */
  ids: ReadonlySet<number>;
  /** The saved products, priced by the API. Filled by `refresh()` (the wishlist page); changes made here keep it in step. */
  items: Product[];
  count: number;
  limit: number;
  status: Status;
  has: (id: number) => boolean;
  /** Saves or removes a product. Returns false when nobody is signed in (the caller then asks them to sign in). */
  toggle: (id: number, name?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
};

const WishlistContext = createContext<Ctx | null>(null);

const NONE: ReadonlySet<number> = new Set();

/**
 * The signed-in customer's wishlist. Signed out there is none (it belongs to an account; the buttons ask the visitor
 * to sign in). Signed in, the saved ids are read once and every heart shows from them; a click changes the heart at
 * once and is sent to /api/favorites/{id} (idempotent PUT/DELETE), going back if the server refuses. Requests are
 * sent one after another, so a quick double click cannot reach the server out of order.
 */
export function WishlistProvider({ locale, t, children }: { locale: Locale; t: WishlistLabels; children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useSite();
  const router = useRouter();
  const userId = user?.id ?? null;

  const [ids, setIds] = useState<ReadonlySet<number>>(NONE);
  const [items, setItems] = useState<Product[]>([]);
  const [limit, setLimit] = useState(200);
  const [status, setStatus] = useState<Status>("idle");
  const idsRef = useRef(ids);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const generation = useRef(0); // bumped on sign-in/out so a late answer for a previous account is ignored

  const apply = useCallback((next: ReadonlySet<number>) => {
    idsRef.current = next;
    setIds(next);
  }, []);

  const load = useCallback(async () => {
    const mine = generation.current;
    setStatus((s) => (s === "ready" ? s : "loading"));
    const res = await checkoutCall<Favorites>("GET", "", locale, undefined, "/api/favorites");
    if (mine !== generation.current) return;
    if (!res.ok || !res.data) {
      setStatus((s) => (s === "ready" ? s : "error"));
      return;
    }
    apply(new Set(res.data.ids));
    setItems(res.data.items);
    setLimit(res.data.limit);
    setStatus("ready");
  }, [locale, apply]);

  useEffect(() => {
    generation.current++;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the account changes, then read the new account's list
    apply(NONE);
    setItems([]);
    if (userId === null) {
      setStatus("idle");
      return;
    }
    void load();
  }, [userId, load, apply]);

  const toggle = useCallback(
    async (id: number, name?: string) => {
      if (userId === null) return false;
      const want = !idsRef.current.has(id);
      const mine = generation.current;
      const before = idsRef.current;
      const after = new Set(before);
      if (want) after.add(id);
      else after.delete(id);
      apply(after);
      if (!want) setItems((list) => list.filter((p) => p.id !== id));

      const task = async () => {
        const res = await checkoutCall<FavoriteChange>(want ? "PUT" : "DELETE", want ? `/${id}?locale=${locale}` : `/${id}`, locale, undefined, "/api/favorites");
        if (mine !== generation.current) return;
        if (res.ok) {
          toast(
            want
              ? { title: t.added, sub: name, action: { label: t.view, run: () => router.push(routes.favorites(locale)) } }
              : { title: t.removed, sub: name },
          );
          return;
        }
        // the server refused: put the heart back the way it was
        const back = new Set(idsRef.current);
        if (before.has(id)) back.add(id);
        else back.delete(id);
        apply(back);
        if (!want) void load();
        toast({ title: res.code === WISHLIST_FULL ? t.full : t.error });
      };
      const next = chain.current.then(task, task);
      chain.current = next;
      await next;
      return true;
    },
    [userId, locale, t, toast, router, apply, load],
  );

  const value = useMemo<Ctx>(
    () => ({ ids, items, count: ids.size, limit, status, has: (id) => ids.has(id), toggle, refresh: load }),
    [ids, items, limit, status, toggle, load],
  );
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): Ctx {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside <WishlistProvider>");
  return ctx;
}
