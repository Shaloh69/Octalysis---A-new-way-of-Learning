// scratch: look at the first-run tour (8 Oct 2026), at 1440 and 380. Not a spec.
import { chromium } from "@playwright/test";
import { S006 } from "../design/specs/_chat-fixture.ts";

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const browser = await chromium.launch();
for (const width of [1440, 380]) {
  const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 800 } });
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), S006);
  page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
  await page.goto("http://localhost:5185/app", { waitUntil: "domcontentloaded" });
  await page.locator("[data-tour-root]").waitFor({ timeout: 25000 });
  console.log(width, "tour started by itself; steps:", await page.locator(".tour-count").innerText());
  for (let i = 0; i < 9; i += 1) {
    await page.waitForTimeout(450);
    if ([0, 1, 4, 5, 7, 8].includes(i)) await page.screenshot({ path: `${dir}/tour-${width}-${i + 1}.png` });
    const next = page.locator(".tour-actions .button-primary");
    if (i < 8) await next.click();
  }
  await page.getByRole("button", { name: "Done" }).click();
  await page.locator("[data-tour-root]").waitFor({ state: "detached" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  console.log(width, "after reload, tour shown again:", await page.locator("[data-tour-root]").count());
  await page.locator(".star-help").click();
  await page.locator("[data-tour-root]").waitFor();
  console.log(width, "? brings it back:", await page.locator("[data-tour-root]").count());
  await page.close();
}
await browser.close();
