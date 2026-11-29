import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { noindexFor, PRODUCTION_HOST } from "../../lib/seo-flags";

/** Run with: npm run test:seo (plain Node, no database, no network). */
const REAL = `https://${PRODUCTION_HOST}`;

test("noindex is on unless production + the real domain + SEO_NOINDEX=false", () => {
  assert.equal(noindexFor({ NODE_ENV: "production", SITE_URL: REAL, SEO_NOINDEX: "false" }), false, "the one combination that may be indexed");
  // each missing condition alone keeps the site out of search engines
  assert.equal(noindexFor({ NODE_ENV: "production", SITE_URL: REAL }), true, "flag unset");
  assert.equal(noindexFor({ NODE_ENV: "production", SITE_URL: REAL, SEO_NOINDEX: "true" }), true);
  assert.equal(noindexFor({ NODE_ENV: "production", SITE_URL: REAL, SEO_NOINDEX: "0" }), true, "only the exact word false counts");
  assert.equal(noindexFor({ NODE_ENV: "development", SITE_URL: REAL, SEO_NOINDEX: "false" }), true, "dev server");
  assert.equal(noindexFor({ NODE_ENV: "test", SITE_URL: REAL, SEO_NOINDEX: "false" }), true);
  assert.equal(noindexFor({ SITE_URL: REAL, SEO_NOINDEX: "false" }), true, "NODE_ENV missing");
  for (const site of ["http://localhost:3000", "https://staging.e-giftly.com", "https://egiftly.com", "https://e-giftly.com.evil.test", "", "not a url"]) {
    assert.equal(noindexFor({ NODE_ENV: "production", SITE_URL: site, SEO_NOINDEX: "false" }), true, `staging/other host ${site || "(empty)"}`);
  }
  assert.equal(noindexFor({ NODE_ENV: "production", SEO_NOINDEX: "false" }), true, "SITE_URL missing");
});

test("the process environment is noindex whenever it is not production on the real domain", () => {
  const real = process.env.NODE_ENV === "production" && process.env.SITE_URL === REAL;
  if (!real) assert.equal(noindexFor(process.env), true);
});

test("no committed or local env file turns indexing on for a non-production setup", () => {
  const root = join(__dirname, "..", "..");
  for (const name of [".env.example", ".env.local", ".env.development", ".env.test", ".env.staging"]) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    const vars: Record<string, string> = {};
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    // how that file would be used by `next dev` / a staging build: never NODE_ENV=production on the real domain unless it says so itself
    assert.equal(noindexFor({ ...vars, NODE_ENV: "development" }), true, `${name} would be indexable under next dev`);
    if (vars.SEO_NOINDEX === "false") {
      assert.equal(vars.SITE_URL, REAL, `${name} sets SEO_NOINDEX=false but SITE_URL is not the real domain`);
    }
  }
  const example = readFileSync(join(root, ".env.example"), "utf8");
  assert.match(example, /^SEO_NOINDEX=true$/m, ".env.example must ship with SEO_NOINDEX=true");
});
