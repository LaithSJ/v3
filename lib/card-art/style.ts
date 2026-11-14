import config from "@/config/brands.json";

/** Pure module (no Next.js imports): shared by the website and the card CLI (scripts/card). */

export type Deco = "orb" | "lines" | "rings" | "conic" | "quad";

export type WordmarkStyle = { weight: number; tracking: number; italic: boolean; scaleY: number };

export type CardStyle = {
  wordmark: string;
  background: string;
  foreground: string;
  wordmarkColor: string;
  accent: string;
  swatch: string;
  wordmarkStyle: WordmarkStyle;
  deco: Deco;
  type: string | null;
};

export type PlatformStyle = { background: string; icon: string; foreground: string; light: boolean };

type RawStyle = {
  wordmark?: string;
  background: string;
  foreground: string;
  wordmarkColor?: string;
  accent: string;
  swatch: string;
  wordmarkStyle?: Partial<WordmarkStyle>;
  deco: string;
  type?: string;
  platform?: { background: string; icon: string; foreground?: string; light?: boolean };
};

const brands = config.brands as Record<string, RawStyle>;
const categories = config.categories as Record<string, RawStyle>;
const fallback = config.default as RawStyle;

const DECOS: Deco[] = ["orb", "lines", "rings", "conic", "quad"];

/** Art style for a brand: its own entry, else its category's, else the default. The name is used as-is. */
export function cardStyle(brandSlug: string, brandName: string, categorySlug?: string | null): CardStyle {
  const raw = brands[brandSlug] ?? (categorySlug ? categories[categorySlug] : undefined) ?? fallback;
  const ws = raw.wordmarkStyle ?? {};
  return {
    wordmark: raw.wordmark ?? brandName,
    background: raw.background,
    foreground: raw.foreground,
    wordmarkColor: raw.wordmarkColor ?? raw.foreground,
    accent: raw.accent,
    swatch: raw.swatch,
    wordmarkStyle: {
      weight: ws.weight ?? 700,
      tracking: ws.tracking ?? -0.02,
      italic: ws.italic ?? false,
      scaleY: ws.scaleY ?? 1,
    },
    deco: (DECOS as string[]).includes(raw.deco) ? (raw.deco as Deco) : "orb",
    type: raw.type ?? null,
  };
}

/** "Shop by platform" tile style, or a neutral one derived from the card style. */
export function platformStyle(brandSlug: string, brandName: string, categorySlug?: string | null): PlatformStyle {
  const p = brands[brandSlug]?.platform;
  if (p) return { background: p.background, icon: p.icon, foreground: p.foreground ?? "#fff", light: p.light ?? false };
  const s = cardStyle(brandSlug, brandName, categorySlug);
  return { background: s.background, icon: "grid", foreground: s.foreground, light: false };
}

/** Stable 4-digit "card number" so the same card always shows the same digits. */
export function maskedDigits(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return String(1000 + ((h >>> 0) % 9000));
}

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };
const SHORT_GAME_UNITS = new Set(["UC", "CP", "VP", "RP"]);
const DURATION: Record<string, string> = { MONTH: "MO", YEAR: "YR", WEEK: "WK", DAY: "D" };

function amount(n: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}

/**
 * Text printed on the card: the big value and the small type label above it.
 *   {50, USD} → "$50" / GIFT CARD      {100, AED} → "AED 100" / GIFT CARD
 *   {660, UC} → "660 UC" / IN-GAME CREDIT   {1080, DIAMONDS} → "1,080" / DIAMONDS
 *   {3, MONTH} → "3 MO" / SUBSCRIPTION      null → "" / GIFT CARD (brand-only card)
 */
export function cardFace(faceValue: { amount: number; unit: string } | null, style: Pick<CardStyle, "type">) {
  if (!faceValue) return { value: "", type: style.type ?? "GIFT CARD" };
  const { amount: n, unit } = faceValue;
  if (SYMBOL[unit]) return { value: `${SYMBOL[unit]}${amount(n)}`, type: style.type ?? "GIFT CARD" };
  if (DURATION[unit]) return { value: `${amount(n)} ${DURATION[unit]}`, type: style.type ?? "SUBSCRIPTION" };
  if (/^[A-Z]{3}$/.test(unit) && !SHORT_GAME_UNITS.has(unit)) return { value: `${unit} ${amount(n)}`, type: style.type ?? "GIFT CARD" };
  if (SHORT_GAME_UNITS.has(unit)) return { value: `${amount(n)} ${unit}`, type: style.type ?? "IN-GAME CREDIT" };
  return { value: amount(n), type: unit.replace(/-/g, "-") };
}
