// scratch: zoom into the map toward the belt and photograph it (6 Oct 2026, the belt squares)
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
const [, , out, url = "http://localhost:5185"] = process.argv;
const SECRET = "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const h = b64({ alg: "HS256", typ: "JWT" });
const p = b64({ sub: "dddddddd-1111-4000-8000-000000000006", email: "232129006@example.com", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role: "student", student_id: "232129006" } });
const tok = `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const page = await ctx.newPage();
await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), tok);
await page.goto(`${url}/app`, { waitUntil: "domcontentloaded" });
await page.locator(".starmap-stage canvas").waitFor({ timeout: 30000 });
await page.waitForTimeout(4000);
const pick = process.argv[4];
if (pick) {
  // Choose a planet by its accessible button: the camera frames it.
  await page.locator(`input[data-planet="${pick}"]`).check({ force: true });
  await page.waitForTimeout(2500);
}
const box = await page.locator(".starmap-stage canvas").boundingBox();
await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
for (let i = 0; i < Number(process.argv[5] ?? 6); i++) {
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(250);
}
await page.waitForTimeout(800);
await page.locator(".starmap-stage canvas").screenshot({ path: out });
await browser.close();
console.log("saved", out);
