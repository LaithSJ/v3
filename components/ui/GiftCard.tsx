"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import styles from "./GiftCard.module.css";

type Props = {
  brandSlug: string;
  brandName: string;
  categorySlug?: string | null;
  faceValue?: { amount: number; unit: string } | null;
  /** The denomination's own picture from the backend (denominations.denomination_logo). When set it is shown instead of the drawn art. */
  image?: string | null;
  /** next/image `sizes` for the picture; defaults to a card-sized tile. */
  sizes?: string;
  /** Load the picture eagerly (above-the-fold hero). */
  priority?: boolean;
  /** Seed for the masked card number; defaults to the brand. */
  seed?: string;
  className?: string;
};

/** Shown when a denomination or brand has no picture in the database, or its picture does not load. */
export const NO_IMAGE = "/media/no-image.webp";

/**
 * A gift card's picture: the denomination's own image from the backend. Without one (or when it fails to load) the
 * eGiftly "no image" card is shown instead, so every place has the same, honest placeholder.
 * Decorative: the product name is always shown as text next to it, so it is hidden from screen readers.
 */
export default function GiftCard({ image = null, sizes = "(max-width: 640px) 50vw, 320px", priority = false, className }: Props) {
  const [broken, setBroken] = useState(false);
  // An image that already failed before hydration never fires onError on the client: check on mount.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setBroken(true);
  }, []);
  const real = Boolean(image) && !broken;
  return (
    <span dir="ltr" className={`${styles.gc} ${styles.photo} ${className ?? ""}`}>
      <Image
        ref={real ? imgRef : undefined}
        src={real ? (image as string) : NO_IMAGE}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        className={styles.img}
        onError={real ? () => setBroken(true) : undefined}
      />
    </span>
  );
}
