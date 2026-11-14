// Screenshot a page at several widths: node tests/visual/shoot.mjs <url> <outPrefix> [widths=1440,1280,768,390] [--full] [--mega]
import { chromium } from "@playwright/test";

const [url, prefix, widthsArg = "1440,1280,768,390", ...flags] = process.argv.slice(2);
const full = flags.includes("--full");
const browser = await chromium.launch();
for (const w of widthsArg.split(",").map(Number)) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (flags.includes("--mega") && w >= 1100) {
    await page.locator("button[aria-controls='mega-menu']").first().click();
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${prefix}-${w}.png`, fullPage: full });
  await page.close();
}
await browser.close();
