// Scratch: list buttons near the bottom-right corner of a page, to find a chat launcher.
import { chromium } from "@playwright/test";
const [, , url] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(process.argv[3] ?? 1440), height: 800 } });
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1500);
const found = await page.evaluate(() =>
  [...document.querySelectorAll("button, [role=button], a")]
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, label: el.getAttribute("aria-label"), title: el.getAttribute("title"), cls: String(el.className).slice(0, 60), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) };
    })
    .filter((b) => b.x > window.innerWidth - 120 && b.y > window.innerHeight - 140 && b.y < window.innerHeight),
);
console.log(JSON.stringify(found, null, 1));
await browser.close();
