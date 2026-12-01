// scratch: capture a public chat UI as a template reference (signed out)
// usage: node scripts/.chat-ref.tmp.mjs <url> <out.png> <width> [height] [waitMs] [clickText]
import { chromium } from "@playwright/test";
const [, , url, out, width, height = "900", waitMs = "6000", clickText] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
const res = await page.goto(url, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(Number(waitMs));
if (clickText) {
  await page.getByText(clickText, { exact: true }).first().click();
  await page.waitForTimeout(Number(waitMs));
}
console.log("status", res?.status(), "final", page.url(), "title", await page.title());
await page.screenshot({ path: out, fullPage: false });
await browser.close();
