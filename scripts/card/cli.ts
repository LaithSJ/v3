/**
 * Gift card image generator (1.586:1, the website's card art) → WebP.
 *
 *   npm run card -- --brand playstation --value "$50"
 *   npm run card -- --brand steam --value "$20" --type "WALLET CODE" --out card-output
 *   npm run card -- --batch scripts/card/example-batch.json
 *
 * Batch file: [{ "brand": "playstation", "values": ["$10", "$50"], "name"?, "category"?, "type"? }]
 * Writes <out>/<brand>/<value>-1200.webp and -600.webp, plus <out>/contact-sheet.html.
 *
 * Rendered from code (same SVG builder as the website), never an image model. Text is converted
 * to vector outlines from bundled fonts, so the output is byte-identical on every run.
 * Brand styles: config/brands.json. Brand names are plain text, never logos.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { cardStyle, maskedDigits } from "../../lib/card-art/style";
import { buildCardSvg } from "../../lib/card-art/svg";
import { pathText } from "./fonts";

type Job = { brand: string; name?: string; category?: string; type?: string; values: string[] };

const { values: args } = parseArgs({
  options: {
    brand: { type: "string" },
    name: { type: "string" },
    category: { type: "string" },
    value: { type: "string", default: "" },
    type: { type: "string" },
    batch: { type: "string" },
    out: { type: "string", default: "card-output" },
    sizes: { type: "string", default: "1200,600" },
    help: { type: "boolean", short: "h" },
  },
});

if (args.help || (!args.brand && !args.batch)) {
  console.log(`Usage:
  npm run card -- --brand <slug> --value "<text>" [--name "<brand name>"] [--category <slug>] [--type "GIFT CARD"] [--out dir] [--sizes 1200,600]
  npm run card -- --batch <file.json> [--out dir]`);
  process.exit(args.help ? 0 : 1);
}

const sizes = args.sizes.split(",").map((s) => Number(s.trim())).filter((n) => n > 0);
const outDir = resolve(args.out);

const titleCase = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const fileSlug = (value: string) =>
  value
    .replace(/\$/g, "usd-").replace(/€/g, "eur-").replace(/£/g, "gbp-")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "blank";

const jobs: Job[] = args.batch
  ? (JSON.parse(readFileSync(resolve(args.batch), "utf8")) as Job[])
  : [{ brand: args.brand!, name: args.name, category: args.category, type: args.type, values: [args.value] }];

/** SVG for one card, with text as outlines. */
export function cardSvg(job: Job, value: string): string {
  const style = cardStyle(job.brand, job.name ?? titleCase(job.brand), job.category);
  return buildCardSvg(
    { style, value, type: job.type ?? style.type ?? "GIFT CARD", digits: maskedDigits(`${job.brand}:${value}`) },
    pathText,
    "c",
  );
}

type Sheet = { brand: string; value: string; files: string[] };

async function main() {
  const sheet: Sheet[] = [];
  for (const job of jobs) {
    const dir = join(outDir, job.brand);
    mkdirSync(dir, { recursive: true });
    for (const value of job.values) {
      const svg = Buffer.from(cardSvg(job, value));
      const files: string[] = [];
      for (const width of sizes) {
        const file = join(dir, `${fileSlug(value)}-${width}.webp`);
        // density 96 renders the 1586-wide viewBox at ~2100px before downscaling, for crisp edges
        await sharp(svg, { density: 96 }).resize({ width }).webp({ quality: 92, effort: 6, smartSubsample: true }).toFile(file);
        files.push(file);
      }
      sheet.push({ brand: job.brand, value, files });
      console.log(`✓ ${job.brand} ${value || "(no value)"} → ${files.map((f) => f.replace(outDir + "/", "")).join(", ")}`);
    }
  }
  writeFileSync(join(outDir, "contact-sheet.html"), contactSheet(sheet));
  console.log(`\n${sheet.length} card(s). Contact sheet: ${join(outDir, "contact-sheet.html")}`);
}

function contactSheet(items: Sheet[]): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const byBrand = new Map<string, Sheet[]>();
  items.forEach((i) => byBrand.set(i.brand, [...(byBrand.get(i.brand) ?? []), i]));
  const sections = [...byBrand.entries()]
    .map(([brand, cards]) => `<section><h2>${esc(brand)} <small>${cards.length}</small></h2><div class="grid">${cards
      .map((c) => {
        const rel = c.files.map((f) => f.replace(outDir + "/", ""));
        return `<figure><img src="${esc(rel[rel.length - 1] ?? rel[0])}" srcset="${rel.map((r, i) => `${esc(r)} ${sizes[i]}w`).join(", ")}" sizes="300px" alt="${esc(`${brand} ${c.value}`)}" loading="lazy"><figcaption>${esc(c.value || "(no value)")} · ${rel.map((r) => `<a href="${esc(r)}">${esc(r.split("-").pop()!.replace(".webp", "px"))}</a>`).join(" ")}</figcaption></figure>`;
      })
      .join("")}</div></section>`)
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Card contact sheet</title>
<style>
:root{color-scheme:light dark;--bg:#F6F7F9;--fg:#0B1530;--muted:#5F6B84;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0B1530;--fg:#EEF1F6;--muted:#AAB3C8;--card:#141F3D}}
body{margin:0;padding:24px 16px;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px}p{color:var(--muted);margin:0 0 24px}
h2{font-size:16px;margin:28px 0 12px}h2 small{color:var(--muted);font-weight:500}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
figure{margin:0;background:var(--card);border-radius:12px;padding:14px}
img{width:100%;height:auto;display:block}figcaption{margin-top:10px;color:var(--muted);font-size:13px}a{color:inherit}
</style></head><body><h1>Gift card contact sheet</h1><p>${items.length} cards · sizes ${sizes.join(", ")}px · generated from config/brands.json</p>${sections}</body></html>`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
