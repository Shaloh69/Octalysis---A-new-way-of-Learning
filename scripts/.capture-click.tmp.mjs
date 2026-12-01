// Scratch: capture a reference page at a width, optionally clicking something open first.
//   node scripts/.capture-click.tmp.mjs <url> <out.png> <width> [clickSelector] [waitMs]
import { chromium } from "@playwright/test";
const [, , url, out, width, click, waitMs] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(width) < 600 ? 800 : 900 } });
const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => { console.log("goto:", e.message); return null; });
await page.waitForTimeout(Number(waitMs ?? 1500));
if (click) {
  try {
    if (click.startsWith("xy:")) {
      const [x, y] = click.slice(3).split(",").map(Number);
      await page.mouse.click(x, y);
    } else {
      await page.locator(click).first().click({ timeout: 8000 });
    }
    await page.waitForTimeout(1500);
    console.log("clicked", click);
  } catch (e) {
    console.log("click failed:", e.message.split("\n")[0]);
  }
}
console.log("status", res?.status(), "| title", await page.title(), "| final url", page.url());
await page.screenshot({ path: out, fullPage: false });
await browser.close();
