// scratch: probe candidate template URLs (8 Oct 2026). Captures at 380 and 1440 into the scratchpad; prints status and headings.
import { chromium } from "@playwright/test";

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const urls = process.argv.slice(2);
const browser = await chromium.launch();
for (const [i, url] of urls.entries()) {
  for (const [w, h] of [[380, 800], [1440, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
    const page = await ctx.newPage();
    const res = await page.goto(url, { waitUntil: "load", timeout: 45000 }).catch((e) => ({ status: () => "ERR " + String(e).slice(0, 60) }));
    await page.waitForTimeout(5000);
    const heads = await page.locator("h1,h2,h3").allInnerTexts().catch(() => []);
    console.log(i, w, url, "status", res?.status?.(), "title", JSON.stringify(await page.title()), "headings", JSON.stringify(heads.slice(0, 5)));
    await page.screenshot({ path: `${dir}/probe-${i}-${w}.png` });
    await ctx.close();
  }
}
await browser.close();
