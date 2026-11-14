"use client";

import { useId } from "react";
import { cardFace, cardStyle, maskedDigits } from "@/lib/card-art/style";
import { buildCardSvg, webText } from "@/lib/card-art/svg";
import styles from "./GiftCard.module.css";

type Props = {
  brandSlug: string;
  brandName: string;
  categorySlug?: string | null;
  faceValue?: { amount: number; unit: string } | null;
  /** Seed for the masked card number; defaults to the brand. */
  seed?: string;
  className?: string;
};

/**
 * Gift card artwork (1.586:1), drawn as inline SVG from the same builder the card CLI uses.
 * Decorative: the product name is always shown as text next to it, so it is hidden from screen readers.
 * A client component so the page payload carries only these props, not the SVG a second time;
 * the SVG is still server-rendered into the HTML.
 */
export default function GiftCard({ brandSlug, brandName, categorySlug, faceValue = null, seed, className }: Props) {
  const uid = "gc" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const style = cardStyle(brandSlug, brandName, categorySlug);
  const face = cardFace(faceValue, style);
  const svg = buildCardSvg(
    { style, value: face.value, type: face.type, digits: maskedDigits(seed ?? brandSlug) },
    webText,
    uid,
    'aria-hidden="true" focusable="false"',
  );
  return <span dir="ltr" className={`${styles.gc} ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
