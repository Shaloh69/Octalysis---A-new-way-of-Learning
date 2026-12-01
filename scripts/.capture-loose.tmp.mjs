import { chromium } from "@playwright/test";
const [, , url, out, width, wait] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 1000 } });
const res = await page.goto(url, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(Number(wait ?? 6000));
console.log("status", res?.status(), "title", await page.title());
await page.screenshot({ path: out, fullPage: false });
await browser.close();
