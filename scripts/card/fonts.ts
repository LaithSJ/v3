import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import opentype from "opentype.js";
import type { TextRenderer, TextRun } from "../../lib/card-art/svg";

/**
 * Text → SVG path outlines from bundled font files, so a card renders identically on any machine
 * (no system fonts involved). Fonts come from pinned @fontsource packages (OFL-licensed).
 */
const require = createRequire(import.meta.url);
type Font = ReturnType<typeof opentype.parse>;
const cache = new Map<string, Font>();

function load(pkg: string, file: string): Font {
  const key = `${pkg}/${file}`;
  if (!cache.has(key)) {
    const path = require.resolve(`@fontsource/${pkg}/files/${file}`);
    const buf = readFileSync(path);
    cache.set(key, opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  }
  return cache.get(key)!;
}

const DISPLAY_WEIGHTS = [600, 700, 800, 900];
function fontFor(run: TextRun): Font {
  if (run.family === "mono") return load("ibm-plex-mono", "ibm-plex-mono-latin-600-normal.woff");
  if (run.family === "body") return load("inter", "inter-latin-600-normal.woff");
  const w = DISPLAY_WEIGHTS.reduce((best, x) => (Math.abs(x - run.weight) < Math.abs(best - run.weight) ? x : best));
  return load("inter-tight", `inter-tight-latin-${w}-${run.italic ? "italic" : "normal"}.woff`);
}

/** Lays out glyphs one by one (no OpenType shaping, which opentype.js can't do for these fonts). */
function layout(font: Font, text: string, size: number, tracking: number) {
  const scale = size / font.unitsPerEm;
  const glyphs = [...text].map((ch) => font.charToGlyph(ch));
  const xs: number[] = [];
  let x = 0;
  glyphs.forEach((g, i) => {
    xs.push(x);
    let kern = 0;
    if (i + 1 < glyphs.length) {
      try {
        kern = font.getKerningValue(g, glyphs[i + 1]);
      } catch {
        kern = 0;
      }
    }
    x += ((g.advanceWidth ?? 0) + kern) * scale + tracking * size;
  });
  return { glyphs, xs, width: x };
}

const r = (v: number) => Number(v.toFixed(2));

export const pathText: TextRenderer = (run) => {
  const font = fontFor(run);
  const { glyphs, xs, width } = layout(font, run.text, run.size, run.tracking);
  const x0 = run.anchor === "end" ? run.x - width : run.x;
  const d = glyphs
    .map((g, i) => g.getPath(x0 + xs[i], run.y, run.size).commands)
    .flat()
    .map((c) => {
      switch (c.type) {
        case "M": return `M${r(c.x)} ${r(c.y)}`;
        case "L": return `L${r(c.x)} ${r(c.y)}`;
        case "Q": return `Q${r(c.x1)} ${r(c.y1)} ${r(c.x)} ${r(c.y)}`;
        case "C": return `C${r(c.x1)} ${r(c.y1)} ${r(c.x2)} ${r(c.y2)} ${r(c.x)} ${r(c.y)}`;
        default: return "Z";
      }
    })
    .join("");
  // Synthesised italics are never needed: italic weights are real font files.
  return `<path d="${d}" fill="${run.fill}"${run.opacity !== undefined ? ` opacity="${run.opacity}"` : ""}${run.transform ? ` transform="${run.transform}"` : ""}/>`;
};
