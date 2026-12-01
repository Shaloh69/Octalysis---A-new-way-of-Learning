import { chromium } from "@playwright/test";
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const res = await page.goto("https://ui.shadcn.com/docs/components/switch", { waitUntil: "networkidle", timeout: 60000 });
console.log("status", res?.status(), "title", await page.title());
await page.waitForTimeout(2500);
const sw = page.locator('[role="switch"]').first();
console.log("switches", await page.locator('[role="switch"]').count());
if (await sw.count()) {
  await sw.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "design/templates/console/studio-moons/graded-switch/template.png" });
}
await b.close();
