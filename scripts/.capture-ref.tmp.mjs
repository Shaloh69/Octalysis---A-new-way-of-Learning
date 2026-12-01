import { chromium } from "@playwright/test";
const [, , url, out, width, selector] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 1000 } });
const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
console.log("status", res?.status(), "title", await page.title());
if (selector) {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  await el.screenshot({ path: out });
} else {
  await page.screenshot({ path: out, fullPage: false });
}
await browser.close();
