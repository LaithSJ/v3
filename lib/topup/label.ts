import type { TopupItem } from "./schemas";

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** "60 UC" when the product has a face value, else its name without the back-office "Direct Topup" suffix. */
export function itemLabel(item: Pick<TopupItem, "name" | "faceValue" | "faceUnit">, nf: Intl.NumberFormat): string {
  if (item.faceValue && item.faceUnit) return `${nf.format(item.faceValue)} ${item.faceUnit}`;
  return item.name.replace(/\s*[-–]?\s*direct\s*top-?\s*up\s*$/i, "").trim() || item.name;
}
