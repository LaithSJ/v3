import type { CardStyle } from "./style";

/**
 * Builds the gift card artwork as an SVG string, reproducing the prototype's `.gc` CSS
 * (styles.css) at a fixed 1586×1000 viewBox: 1% of the card width ("cq") = 15.86 units.
 * Pure: shared by the website (inline SVG, real <text>) and the CLI (text converted to paths).
 */

export const W = 1586;
export const H = 1000;
const CQ = W / 100;

export type TextRun = {
  text: string;
  x: number;
  y: number; // baseline
  size: number;
  weight: number;
  family: "display" | "body" | "mono";
  tracking: number; // em
  italic?: boolean;
  anchor: "start" | "end";
  fill: string;
  opacity?: number;
  transform?: string;
};

/** Turns a text run into SVG markup. Website: <text>; CLI: <path> outlines (deterministic). */
export type TextRenderer = (run: TextRun) => string;

export type CardSpec = {
  style: CardStyle;
  value: string; // "$50", "660 UC", "" for brand-only
  type: string; // "GIFT CARD"
  digits: string; // "4821"
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => Number(v.toFixed(2)).toString();

/* ---------- CSS gradient parsing ---------- */

type Stop = { color: string; offset: number };

/** Parses `linear-gradient(140deg,#2E3B4E 0%,#131A22 72%)`. Stops without % are spread evenly. */
export function parseLinearGradient(css: string): { angle: number; stops: Stop[] } {
  const m = css.trim().match(/^linear-gradient\(\s*(-?[\d.]+)deg\s*,(.*)\)$/i);
  if (!m) throw new Error(`Unsupported background "${css}". Use linear-gradient(<angle>deg, <color> <pct>%, ...).`);
  const parts = m[2].split(/,(?![^(]*\))/).map((p) => p.trim()).filter(Boolean);
  const raw = parts.map((p) => {
    const pm = p.match(/^(.*?)\s+(-?[\d.]+)%$/);
    return pm ? { color: pm[1], offset: Number(pm[2]) / 100 } : { color: p, offset: NaN };
  });
  raw.forEach((s, i) => {
    if (Number.isNaN(s.offset)) s.offset = raw.length === 1 ? 0 : i / (raw.length - 1);
  });
  return { angle: Number(m[1]), stops: raw };
}

/** CSS gradient angle over a box → SVG userSpaceOnUse x1/y1/x2/y2 (same maths as the CSS spec). */
function gradientLine(angle: number, x: number, y: number, w: number, h: number) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const len = Math.abs(w * dx) + Math.abs(h * dy);
  const cx = x + w / 2;
  const cy = y + h / 2;
  return { x1: cx - (dx * len) / 2, y1: cy - (dy * len) / 2, x2: cx + (dx * len) / 2, y2: cy + (dy * len) / 2, dx, dy, len };
}

function linearGradient(id: string, angle: number, stops: Stop[], box = { x: 0, y: 0, w: W, h: H }) {
  const g = gradientLine(angle, box.x, box.y, box.w, box.h);
  const s = stops
    .map((st) => {
      const { color, opacity } = splitAlpha(st.color);
      return `<stop offset="${n(st.offset)}" stop-color="${color}"${opacity < 1 ? ` stop-opacity="${n(opacity)}"` : ""}/>`;
    })
    .join("");
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(g.x1)}" y1="${n(g.y1)}" x2="${n(g.x2)}" y2="${n(g.y2)}">${s}</linearGradient>`;
}

/** rgba(r,g,b,a) → { rgb(r,g,b), a }; hex and named colours pass through with opacity 1. */
function splitAlpha(color: string): { color: string; opacity: number } {
  const m = color.match(/^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i);
  return m ? { color: `rgb(${m[1]},${m[2]},${m[3]})`, opacity: Number(m[4]) } : { color, opacity: 1 };
}

/* ---------- Text fitting (approximate advance widths, identical on web and CLI) ---------- */

function estimateWidth(text: string, size: number, tracking: number, weight: number): number {
  let em = 0;
  for (const ch of text) {
    if (ch === " ") em += 0.26;
    else if (/[A-Z0-9$€£]/.test(ch)) em += 0.66;
    else if (/[a-z]/.test(ch)) em += 0.53;
    else em += 0.45;
  }
  const boldness = weight >= 800 ? 1.06 : weight >= 700 ? 1.03 : 1;
  return (em * boldness + tracking * Math.max(0, [...text].length - 1)) * size;
}

const fit = (text: string, size: number, tracking: number, weight: number, max: number) => {
  const w = estimateWidth(text, size, tracking, weight);
  return w > max ? (size * max) / w : size;
};

/* ---------- Conic gradient (SVG has none): wedges, softened by the same blur as the CSS ---------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}

function conicWedges(cx: number, cy: number, r: number, fromDeg: number, colors: string[], count = 120) {
  const rgb = colors.map(hexToRgb);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const seg = t * (rgb.length - 1);
    const k = Math.min(rgb.length - 2, Math.floor(seg));
    const f = seg - k;
    const c = rgb[k].map((v, j) => Math.round(v + (rgb[k + 1][j] - v) * f));
    const a1 = ((fromDeg + (i / count) * 360 - 0.6) * Math.PI) / 180;
    const a2 = ((fromDeg + ((i + 1) / count) * 360 + 0.6) * Math.PI) / 180;
    const p1 = [cx + r * Math.sin(a1), cy - r * Math.cos(a1)];
    const p2 = [cx + r * Math.sin(a2), cy - r * Math.cos(a2)];
    out.push(`<path d="M${n(cx)} ${n(cy)}L${n(p1[0])} ${n(p1[1])}A${n(r)} ${n(r)} 0 0 1 ${n(p2[0])} ${n(p2[1])}Z" fill="rgb(${c.join(",")})"/>`);
  }
  return out.join("");
}

/* ---------- The card ---------- */

export function buildCardSvg(spec: CardSpec, renderText: TextRenderer, idPrefix: string, attrs = ""): string {
  const { style } = spec;
  const id = (k: string) => `${idPrefix}-${k}`;
  const bg = parseLinearGradient(style.background);
  const defs: string[] = [];
  const layers: string[] = [];

  // Card shape (border-radius: 5.2% / 8.25%)
  defs.push(`<clipPath id="${id("clip")}"><rect width="${W}" height="${H}" rx="${n(0.052 * W)}" ry="${n(0.0825 * H)}"/></clipPath>`);

  // Background gradient
  defs.push(linearGradient(id("bg"), bg.angle, bg.stops));
  layers.push(`<rect width="${W}" height="${H}" fill="url(#${id("bg")})"/>`);

  // .gc::before — soft accent circle, or blurred conic swirl for d-conic
  if (style.deco === "conic") {
    const r = 60 * CQ;
    const cx = W - 10 * CQ;
    const cy = 0;
    defs.push(`<filter id="${id("blur")}" filterUnits="userSpaceOnUse" x="${n(cx - 3 * r)}" y="${n(cy - 3 * r)}" width="${n(6 * r)}" height="${n(6 * r)}"><feGaussianBlur stdDeviation="${n(10 * CQ)}"/></filter>`);
    layers.push(`<g opacity="0.8" filter="url(#${id("blur")})">${conicWedges(cx, cy, r, 200, ["#FF9EC4", "#FFD38A", "#A7F3D0", "#93C5FD", "#C4B5FD", "#FF9EC4"])}</g>`);
  } else {
    const box = { x: W - 52 * CQ, y: -38 * CQ, s: 78 * CQ };
    const gx = box.x + 0.4 * box.s;
    const gy = box.y + 0.6 * box.s;
    const far = Math.hypot(Math.max(gx - box.x, box.x + box.s - gx), Math.max(gy - box.y, box.y + box.s - gy));
    defs.push(`<radialGradient id="${id("orb")}" gradientUnits="userSpaceOnUse" cx="${n(gx)}" cy="${n(gy)}" r="${n(far)}"><stop offset="0" stop-color="${style.accent}" stop-opacity="0.55"/><stop offset="0.65" stop-color="${style.accent}" stop-opacity="0"/></radialGradient>`);
    layers.push(`<circle cx="${n(box.x + box.s / 2)}" cy="${n(box.y + box.s / 2)}" r="${n(box.s / 2)}" fill="url(#${id("orb")})" opacity="0.55"/>`);
  }

  // .gc-in::before — diagonal stripes (d-lines) or concentric rings (d-rings), under the text
  if (style.deco === "lines") {
    const g = gradientLine(-58, 0, 0, W, H);
    const rot = (Math.atan2(g.dy, g.dx) * 180) / Math.PI;
    defs.push(`<pattern id="${id("stripes")}" patternUnits="userSpaceOnUse" width="${n(5 * CQ)}" height="10" patternTransform="translate(${n(g.x1)} ${n(g.y1)}) rotate(${n(rot)})"><rect x="${n(4.5 * CQ)}" width="${n(0.5 * CQ)}" height="10" fill="${style.accent}"/></pattern>`);
    const mg = gradientLine(110, 0, 0, W, H);
    defs.push(`<linearGradient id="${id("fade")}" gradientUnits="userSpaceOnUse" x1="${n(mg.x1)}" y1="${n(mg.y1)}" x2="${n(mg.x2)}" y2="${n(mg.y2)}"><stop offset="0.35" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>`);
    defs.push(`<mask id="${id("mask")}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#${id("fade")})"/></mask>`);
    layers.push(`<rect width="${W}" height="${H}" fill="url(#${id("stripes")})" opacity="0.16" mask="url(#${id("mask")})"/>`);
  } else if (style.deco === "rings") {
    const cx = W - 5 * CQ;
    const cy = H + 10 * CQ;
    const rings: string[] = [];
    for (let k = 0; 5.5 * k + 5.25 <= 45; k++) {
      rings.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n((5.5 * k + 5.25) * CQ)}" fill="none" stroke="${style.accent}" stroke-opacity="0.7" stroke-width="${n(0.5 * CQ)}"/>`);
    }
    layers.push(`<g opacity="0.5">${rings.join("")}</g>`);
  }

  // Content (.gc-in): padding 7.5cq 8cq
  const padX = 8 * CQ;
  const padY = 7.5 * CQ;
  const fg = style.foreground;

  // Dots: top-right, first one in the accent colour
  const dot = 1.8 * CQ;
  const dotsW = 3 * dot + 2 * 1.4 * CQ;
  const dotsX = W - padX - dotsW;
  const dotY = padY + 1 * CQ + dot / 2;
  for (let i = 0; i < 3; i++) {
    const cx = dotsX + dot / 2 + i * (dot + 1.4 * CQ);
    layers.push(`<circle cx="${n(cx)}" cy="${n(dotY)}" r="${n(dot / 2)}" fill="${i === 0 ? style.accent : fg}"${i === 0 ? "" : ` opacity="0.35"`}/>`);
  }

  // Wordmark: 8.6cq Inter Tight, line-height 1, shrunk to fit beside the dots
  const ws = style.wordmarkStyle;
  const wmMax = W - 2 * padX - dotsW - 4 * CQ;
  const wmSize = fit(style.wordmark, 8.6 * CQ, ws.tracking, ws.weight, wmMax);
  const wmBaseline = padY + 0.863 * wmSize;
  const wmCenter = padY + wmSize / 2;
  layers.push(
    renderText({
      text: style.wordmark, x: padX, y: wmBaseline, size: wmSize, weight: ws.weight, family: "display",
      tracking: ws.tracking, italic: ws.italic, anchor: "start", fill: style.wordmarkColor,
      transform: ws.scaleY !== 1 ? `translate(0 ${n(wmCenter)}) scale(1 ${ws.scaleY}) translate(0 ${n(-wmCenter)})` : undefined,
    }),
  );

  // Bottom row: type label + value (left), masked number (right), bottom-aligned
  const bottom = H - padY;
  const codeText = `•••• ${spec.digits}`;
  const codeSize = 3.2 * CQ;
  const codeW = estimateWidth(codeText, codeSize, 0.12, 600);
  const valSize = spec.value ? fit(spec.value, 11.5 * CQ, -0.03, 700, W - 2 * padX - codeW - 3 * CQ) : 0;
  const valTop = bottom - 0.95 * valSize;
  if (spec.value) {
    layers.push(renderText({ text: spec.value, x: padX, y: bottom - 0.1117 * valSize, size: valSize, weight: 700, family: "display", tracking: -0.03, anchor: "start", fill: fg }));
  }
  const typeSize = 3.3 * CQ;
  layers.push(renderText({ text: spec.type, x: padX, y: valTop - 1.6 * CQ - 0.4117 * typeSize, size: typeSize, weight: 650, family: "body", tracking: 0.16, anchor: "start", fill: fg, opacity: 0.7 }));
  layers.push(renderText({ text: codeText, x: W - padX, y: bottom - 0.14 * codeSize, size: codeSize, weight: 600, family: "mono", tracking: 0.12, anchor: "end", fill: fg, opacity: 0.55 }));

  // d-quad: four-colour bar along the bottom edge (above the text, under the sheen)
  if (style.deco === "quad") {
    const h = 2.6 * CQ;
    ["#4285F4", "#EA4335", "#FBBC04", "#34A853"].forEach((c, i) => {
      layers.push(`<rect x="${n((i * W) / 4)}" y="${n(H - h)}" width="${n(W / 4 + 0.5)}" height="${n(h)}" fill="${c}"/>`);
    });
  }

  // .gc::after — sheen
  defs.push(linearGradient(id("sheen"), 118, [
    { color: "rgba(255,255,255,0.22)", offset: 0 },
    { color: "rgba(255,255,255,0)", offset: 0.38 },
    { color: "rgba(255,255,255,0)", offset: 0.7 },
    { color: "rgba(255,255,255,0.06)", offset: 1 },
  ]));
  layers.push(`<rect width="${W}" height="${H}" fill="url(#${id("sheen")})"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${attrs}><defs>${defs.join("")}</defs><g clip-path="url(#${id("clip")})">${layers.join("")}</g></svg>`;
}

/** Website renderer: real <text>, fonts from the page's CSS variables. */
export const webText: TextRenderer = (r) => {
  const family = r.family === "display" ? "var(--card-font)" : r.family === "mono" ? "var(--mono)" : "var(--font-inter), system-ui, sans-serif";
  const style = `font-family:${family};font-weight:${r.weight};letter-spacing:${n(r.tracking * r.size)}px;font-size:${n(r.size)}px${r.italic ? ";font-style:italic" : ""}`;
  return `<text x="${n(r.x)}" y="${n(r.y)}" fill="${r.fill}"${r.opacity !== undefined ? ` opacity="${r.opacity}"` : ""}${r.anchor === "end" ? ` text-anchor="end"` : ""}${r.transform ? ` transform="${r.transform}"` : ""} style="${style}">${esc(r.text)}</text>`;
};
