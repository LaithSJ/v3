"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { NO_IMAGE } from "./GiftCard";
import styles from "./BrandMark.module.css";

type Props = {
  slug: string;
  name: string;
  category?: string;
  /** The brand's picture: its first denomination's (from the backend). Without one, or when it fails to load, a colour swatch of the brand is drawn. */
  image?: string | null;
  /** Size of the picture's square box in px. */
  box?: number;
  /** No longer used (the fallback is the "no image" card); kept so existing callers still compile. */
  swatchClass?: string;
};

/** A brand's small picture for lists (menus, search, filters): its first denomination's image, else the eGiftly "no image" card. Decorative: the name is always next to it. */
export default function BrandMark({ image, box = 32 }: Props) {
  const [broken, setBroken] = useState(false);
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setBroken(true); // already failed before hydration
  }, []);
  if (image && !broken) {
    return (
      <span className={styles.mark} style={{ width: box, height: box }} aria-hidden="true">
        <Image ref={ref} src={image} alt="" fill sizes={`${box * 2}px`} className={styles.img} onError={() => setBroken(true)} />
      </span>
    );
  }
  return (
    <span className={styles.mark} style={{ width: box, height: box }} aria-hidden="true">
      <Image src={NO_IMAGE} alt="" fill sizes={`${box * 2}px`} className={styles.img} />
    </span>
  );
}
