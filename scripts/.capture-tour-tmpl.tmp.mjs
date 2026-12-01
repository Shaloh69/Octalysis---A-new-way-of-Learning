// scratch: capture the tour reference (Driver.js) with a tour RUNNING, at 380 and 1440, and the chat reference's two views.
import { chromium } from "@playwright/test";

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const browser = await chromium.launch();
for (const [w, h] of [[1440, 900], [380, 800]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
  const page = await ctx.newPage();
  const res = await page.goto("https://driverjs.com/", { waitUntil: "load", timeout: 45000 });
  await page.waitForTimeout(3000);
  console.log(w, "status", res?.status());
  const btns = await page.getByRole("button").allInnerTexts();
  console.log("buttons:", JSON.stringify(btns.slice(0, 20)));
  const links = await page.locator("a").allInnerTexts();
  console.log("links:", JSON.stringify(links.filter((t) => /tour|demo|try|show/i.test(t)).slice(0, 10)));
  const go = page.getByRole("button", { name: /tour|show|demo/i }).first();
  if (await go.count()) {
    await go.click().catch((e) => console.log("click failed", String(e).slice(0, 80)));
    await page.waitForTimeout(1500);
    console.log("popover:", await page.locator(".driver-popover").count());
  }
  await page.screenshot({ path: `${dir}/driver-${w}.png` });
  await ctx.close();
}
await browser.close();
