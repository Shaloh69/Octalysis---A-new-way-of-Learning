// scratch: reproduce "clicking dropdowns blanks the page" on a student's record in the console (8 Oct 2026).
import { chromium } from "@playwright/test";
import { STAFF } from "../design/specs/_chat-fixture.ts";
const S006_ID = `dddddddd-1111-4000-8000-000000000${process.argv[2] ?? "006"}`;

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), STAFF);
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror: " + String(e).slice(0, 400)));
page.on("console", (m) => { if (m.type() === "error") errs.push("console.error: " + m.text().slice(0, 300)); });
await page.goto(`http://localhost:5186/students/${S006_ID}`, { waitUntil: "domcontentloaded" });
await page.locator("[data-moons]").waitFor({ timeout: 25000 });
console.log("record loaded; moon stages:", await page.locator("[data-moon-stage]").count());
const alive = async () => (await page.locator("#root").innerHTML()).length;
console.log("root html length before:", await alive());
const toggles = page.locator(".record-moons-toggle");
const n = await toggles.count();
for (let i = 0; i < n; i += 1) {
  await toggles.nth(i).click();
  await page.waitForTimeout(250);
  const len = await alive();
  if (len < 500) { console.log(`BLANK after clicking moons toggle ${i}`); break; }
}
console.log("after moons toggles, root html length:", await alive());
await page.screenshot({ path: `${dir}/repro-moons.png`, fullPage: false });
// the Actions menu
const actions = page.getByRole("button", { name: /^Actions/ });
if (await actions.count()) {
  await actions.click();
  await page.waitForTimeout(400);
  console.log("after Actions, root html length:", await alive());
  await page.screenshot({ path: `${dir}/repro-actions.png`, fullPage: false });
  await page.keyboard.press("Escape");
}
// the attempt rows: open each, one after another
const att = page.locator("[data-attempt] button[aria-expanded]");
const m = await att.count();
console.log("attempt toggles:", m);
for (let i = 0; i < m; i += 1) {
  await att.nth(i).click();
  await page.waitForTimeout(900);
  const len = await alive();
  console.log("attempt", i, "root html length:", len);
  if (len < 500) { await page.screenshot({ path: `${dir}/repro-blank.png` }); console.log("BLANK after attempt", i); break; }
}
console.log("errors:", JSON.stringify(errs, null, 1));
await browser.close();
