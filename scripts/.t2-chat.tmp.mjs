// Scratch: the chat with teachers, at 1440 and 380.
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
const URL = process.env.OCTA_CONSOLE_URL ?? "http://localhost:5186";
const API = "http://localhost:8090";
const SECRET = "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const tok = (sub, role) => {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ sub, email: "demo@example.com", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role } });
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
};
const T = tok("dddddddd-0000-4000-8000-000000000001", "teacher");
const A = tok("eeeeeeee-0000-4000-8000-000000000002", "admin");
const OUT = "design/templates/console/chat";
const j = (t) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
await fetch(`${API}/api/v1/chat/rooms`, { headers: j(A) });
const room = await (await fetch(`${API}/api/v1/chat/staff-threads`, { method: "POST", headers: j(T), body: JSON.stringify({ userId: "eeeeeeee-0000-4000-8000-000000000002" }) })).json();
await fetch(`${API}/api/v1/chat/rooms/${room.id}/messages`, { method: "POST", headers: j(T), body: JSON.stringify({ body: "Can you cover my 8am on Friday?", mentions: [] }) });
await fetch(`${API}/api/v1/chat/rooms/${room.id}/messages`, { method: "POST", headers: j(A), body: JSON.stringify({ body: "Yes. Send me the stage you are on.", mentions: [] }) });
await fetch(`${API}/api/v1/chat/rooms`, { headers: j(A) });
const browser = await chromium.launch();
for (const [w, h, s] of [[1440, 900, ""], [380, 844, "-380"]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), T);
  await page.goto(`${URL}/chat?room=${room.id}`, { waitUntil: "domcontentloaded" });
  await page.locator(".ch-msgs, .ch-empty").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/staff-thread${s}.png` });
  if (s) {
    await page.getByRole("button", { name: "Back to rooms" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/staff-rail${s}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
console.log("done");
