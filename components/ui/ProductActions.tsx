"use client";

import { useState } from "react";
import Icon from "./Icon";
import { useSite, type CartProduct } from "@/components/providers/SiteProvider";
import { useWish } from "./useWish";
import { addToCart as trackAddToCart, itemOfProduct } from "@/lib/analytics/gtag";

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
        trackAddToCart(itemOfProduct(product, 1));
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

/** The heart on a product: saves it to the signed-in customer's wishlist; signed out it asks them to sign in. */
export function WishButton({ productId, name, label, signInMessage, className = "wish" }: { productId: number; name: string; label: string; signInMessage: string; className?: string }) {
  const { on, toggle } = useWish(productId, name, signInMessage);
  return (
    <button type="button" className={`${className}${on ? " on" : ""}`} aria-label={label} aria-pressed={on} onClick={toggle}>
      <Icon name="heart" />
    </button>
  );
}
