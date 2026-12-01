// Captures the teacher/admin profile reference (shadcn-admin: Settings > Profile).
// Keeps a capture only when the page really rendered its headings (a 200 and a
// saved PNG proved nothing: the second run saved a blank page over a good one).
import { chromium } from "@playwright/test";

const out = "design/templates/console/profile";
const browser = await chromium.launch();
for (const [w, h, name] of [
  [1440, 900, "template.png"],
  [380, 800, "template-380.png"],
]) {
  let kept = false;
  for (let attempt = 1; attempt <= 4 && !kept; attempt += 1) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
    const res = await page.goto("https://shadcn-admin.netlify.app/settings", { waitUntil: "networkidle" }).catch((e) => {
      errs.push(String(e).slice(0, 120));
      return null;
    });
    await page.waitForTimeout(3000);
    const heads = await page.locator("h1,h2,h3").allInnerTexts();
    console.log(name, "attempt", attempt, "status", res?.status(), "headings", JSON.stringify(heads), errs.length ? errs : "");
    if (heads.includes("Profile") || heads.includes("Settings")) {
      await page.screenshot({ path: `${out}/${name}`, fullPage: false });
      kept = true;
    }
    await ctx.close();
  }
  if (!kept) console.log("NOT CAPTURED:", name);
}
await browser.close();
