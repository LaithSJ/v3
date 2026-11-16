"use client";

import { useState } from "react";
import Icon from "./Icon";
import { useSite, type CartProduct } from "@/components/providers/SiteProvider";
import { useSignInPrompt } from "@/components/auth/AuthModalProvider";

type AddProps = {
  product: CartProduct;
  labels: { add: string; added: string; addedTitle: string; viewCart: string };
  className?: string;
  compact?: boolean;
};

export function AddToCartButton({ product, labels, className = "add-btn", compact }: AddProps) {
  const { addToCart, toast, openDrawer } = useSite();
  const [added, setAdded] = useState(false);
  return (
    <button
      type="button"
      className={`${className}${added ? " added" : ""}`}
      onClick={() => {
        addToCart(product);
        setAdded(true);
        setTimeout(() => setAdded(false), 1600);
        toast({ title: labels.addedTitle, sub: product.name, product, action: { label: labels.viewCart, run: () => openDrawer("cart") } });
      }}
    >
      <Icon name={added ? "check" : "bag"} className={compact ? "i-sm" : ""} />
      <span>{added ? labels.added : labels.add}</span>
    </button>
  );
}

/** Wishlists belong to an account, which arrives with the login phase; until then explain that. */
export function WishButton({ label, signInMessage, className = "wish" }: { label: string; signInMessage: string; className?: string }) {
  const signInPrompt = useSignInPrompt();
  return (
    <button type="button" className={className} aria-label={label} onClick={() => signInPrompt(signInMessage)}>
      <Icon name="heart" />
    </button>
  );
}
