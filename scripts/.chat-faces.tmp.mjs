import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
const URL = process.env.OCTA_CONSOLE_URL ?? "http://localhost:5186";
const SECRET = "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const h = b64({ alg: "HS256", typ: "JWT" });
const p = b64({ sub: "dddddddd-0000-4000-8000-000000000001", email: "demo@example.com", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role: "teacher" } });
const tok = `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
const browser = await chromium.launch();
for (const [w, hh, s] of [[1440, 900, ""], [380, 844, "-380"]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: hh } })).newPage();
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), tok);
  await page.goto(`${URL}/chat`, { waitUntil: "domcontentloaded" });
  await page.locator(".ch-msgs").waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `design/templates/console/profile/faces-chat${s}.png` });
}
await browser.close();
