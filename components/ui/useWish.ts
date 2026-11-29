"use client";

import { useCallback } from "react";
import { useSignInPrompt } from "@/components/auth/AuthModalProvider";
import { useWishlist } from "@/components/providers/WishlistProvider";

/**
 * A heart for one product: `on` when it is saved, `toggle` saves or removes it. Signed out, `toggle` shows the
 * "sign in to save" notice (with a Sign in action) instead.
 */
export function useWish(productId: number, name: string | undefined, signInMessage: string) {
  const { has, toggle, status } = useWishlist();
  const signInPrompt = useSignInPrompt();
  const flip = useCallback(async () => {
    if (!(await toggle(productId, name))) signInPrompt(signInMessage);
  }, [toggle, productId, name, signInPrompt, signInMessage]);
  return { on: has(productId), toggle: flip, busy: status === "loading" };
}
