// scratch: look at the graded-moon surfaces (8 Oct 2026). Not a spec.
import { chromium } from "@playwright/test";
import { S006 } from "../design/specs/_stage-fixture.ts";
import { STAFF } from "../design/specs/_chat-fixture.ts";

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const browser = await chromium.launch();

for (const width of [1440, 380]) {
  const h = width === 1440 ? 900 : 800;
  // ---- the student: the moon's panel, then the check's start prompt
  {
    const page = await browser.newPage({ viewport: { width, height: h } });
    await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), S006);
    page.on("pageerror", (e) => console.log("student pageerror:", String(e).slice(0, 200)));
    await page.route("**/api/v1/stages", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      for (const o of body.nodes.find((n) => n.id === "01").objectives) Object.assign(o, { questions: 3 });
      await route.fulfill({ response: res, json: body });
    });
    await page.route("**/api/v1/objectives/01.4/check", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ objectiveId: "01.4", assessmentId: "a55e0000-0000-4000-8000-0000000000d4", title: "Moon 01.4 check", attemptsAllowed: 5, attemptsUsed: 0, best: null, inProgress: false }) }),
    );
    await page.goto("http://localhost:5185/app?stage=01&moon=01.4", { waitUntil: "domcontentloaded" });
    await page.locator(".starmap-body h2").waitFor({ timeout: 25000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${dir}/gm-${width}-1-panel.png` });
    await page.locator(".starmap-body").getByRole("link", { name: "Sit the check" }).click();
    await page.locator("[data-runner=ready]").waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/gm-${width}-2-prompt.png` });
    await page.close();
  }
  // ---- the teacher: the Studio's moons, the switch flipped, the publish dialog
  {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 1100 : 900 } });
    await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), STAFF);
    page.on("pageerror", (e) => console.log("console pageerror:", String(e).slice(0, 200)));
    await page.goto("http://localhost:5186/studio/cpe-412/01", { waitUntil: "domcontentloaded" });
    const card = page.locator("[data-moons]").first();
    await card.waitFor({ timeout: 30000 });
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await card.screenshot({ path: `${dir}/gm-${width}-3-studio.png` });
    const sw = page.getByRole("switch", { name: "Moon 01.2 is graded" });
    if (await sw.count()) {
      await sw.click();
      await page.waitForTimeout(900);
      await card.screenshot({ path: `${dir}/gm-${width}-4-studio-flipped.png` });
      await page.locator("[data-moons-publish]").click();
      await page.locator("[data-moons-dialog]").waitFor();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${dir}/gm-${width}-5-dialog.png` });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      // put it back so the local DB keeps its default
      const again = page.getByRole("switch", { name: "Moon 01.2 is graded" });
      await again.click();
      await page.waitForTimeout(600);
    } else console.log("no switch found");
    await page.close();
  }
  // ---- the gradebook's moon view (nothing sat locally: the honest empty state)
  {
    const page = await browser.newPage({ viewport: { width, height: h } });
    await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), STAFF);
    await page.goto("http://localhost:5186/gradebook", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Moon checks" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Moon checks" }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${dir}/gm-${width}-6-gradebook.png` });
    await page.close();
  }
}
await browser.close();
console.log("captured");
