import { chromium } from "@playwright/test";
import { useFixture } from "../design/specs/_gradebook-fixture.ts";
import { STAFF } from "../design/specs/_chat-fixture.ts";
const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const b = await chromium.launch();
for (const [w, h] of [[1440, 1000], [380, 900]]) {
  const page = await b.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), STAFF);
  await useFixture(page, { moons: 6 });
  await page.goto("http://localhost:5186/gradebook", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Moon checks" }).click();
  await page.waitForTimeout(900);
  await page.locator("section").filter({ hasText: "Students" }).last().screenshot({ path: `${dir}/gb-${w}-moons.png` });
  await page.close();
}
await b.close(); console.log("ok");
