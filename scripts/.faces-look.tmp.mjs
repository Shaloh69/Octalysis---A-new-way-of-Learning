// Scratch: capture the console pages that gained a face, at 1440 and 380 (gitignored).
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";

const URL = process.env.OCTA_CONSOLE_URL ?? "http://localhost:5186";
const SECRET = process.env.SUPABASE_JWT_SECRET ?? "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const tok = (sub, role) => {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ sub, email: "demo@example.com", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role } });
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
};
const STAFF = tok("dddddddd-0000-4000-8000-000000000001", "teacher");
const FACE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='#456'/><circle cx='32' cy='26' r='12' fill='#cba'/><rect x='12' y='42' width='40' height='22' rx='10' fill='#cba'/></svg>");
const S006 = "dddddddd-1111-4000-8000-000000000006";

const browser = await chromium.launch();
for (const [w, h, s] of [[1440, 900, ""], [380, 844, "-380"]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), STAFF);
  await page.route(new RegExp(`/api/v1/console/roster$`), async (route) => {
    const res = await route.fetch();
    const d = await res.json();
    d.students.forEach((r, i) => { if (i % 3 === 0 && r.userId) r.avatar = { ...r.avatar, url: FACE }; });
    return route.fulfill({ response: res, json: d });
  });
  await page.route(new RegExp(`/api/v1/console/students/${S006}$`), async (route) => {
    const res = await route.fetch();
    const d = await res.json();
    d.student.avatar = { url: FACE, hue: 200, variant: 1, removable: true };
    return route.fulfill({ response: res, json: d });
  });
  await page.goto(`${URL}/students`, { waitUntil: "domcontentloaded" });
  await page.locator("[data-student]").first().waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `design/templates/console/profile/faces-roster${s}.png` });
  await page.goto(`${URL}/students/${S006}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `design/templates/console/profile/faces-record${s}.png` });
  await ctx.close();
}
await browser.close();
console.log("done");
