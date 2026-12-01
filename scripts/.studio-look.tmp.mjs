// scratch: look at the Studio's editor at both widths (8 Oct 2026). Not a spec.
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";

const SECRET = process.env.SUPABASE_JWT_SECRET ?? "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const h = b64({ alg: "HS256", typ: "JWT" });
const p = b64({ sub: "dddddddd-0000-4000-8000-000000000001", email: "teacher@example.com", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role: "teacher" } });
const token = `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;

const [, , path = "/studio/cpe-412/04", out = "look", width = "1440", type = ""] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 1000 } });
await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), token);
page.on("console", (m) => { if (m.type() === "error") console.log("console.error:", m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
await page.goto(`http://localhost:5186${path}`, { waitUntil: "domcontentloaded" });
await page.locator("[data-editor-shell]").waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
if (type) {
  await page.locator(".ed-prose .ed-content p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(type, { delay: 15 });
  await page.waitForTimeout(2500);
}
console.log("status:", await page.locator("[data-save-status]").first().getAttribute("data-save-status"), "|", (await page.locator(".ed-status").first().innerText()).replace(/\s+/g, " "));
const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/56cf73e2-23a7-474a-b368-971da759839a/scratchpad";
await page.screenshot({ path: `${dir}/${out}.png`, fullPage: false });
await browser.close();
