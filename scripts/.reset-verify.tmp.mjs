// scratch, untracked: verify the students' email reset on the DEPLOYMENT without
// sending an email. A throwaway auth user (no roster, no profile) gets a
// recovery link from the Admin API (the link the email would carry), a real
// browser opens it on the live student site, sets a new password on
// /reset-password, the new password is proved by signing in, and the user is
// deleted. Prints no secret.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { chromium } from "@playwright/test";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }),
);
const SB = env.SUPABASE_URL.replace(/\/$/, "");
if (!SB.includes("ddvxkbcelpqydnjkffdr")) throw new Error("not the deployment's project");
const SRK = env.SUPABASE_SERVICE_ROLE_KEY;
const WEB = "https://octa-web-dusky.vercel.app";
const OUT = process.argv[2] ?? ".";
const admin = (path, method, body) =>
  fetch(`${SB}/auth/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const email = `octa-reset-test-${Date.now()}@example.com`;
const first = randomBytes(18).toString("base64url");
const next = randomBytes(18).toString("base64url");
let userId = null;
try {
  const c = await admin("/users", "POST", { email, password: first, email_confirm: true, app_metadata: { role: "student" } });
  if (!c.ok) throw new Error(`createUser ${c.status}`);
  userId = (await c.json()).id;
  console.log("throwaway user created");

  const g = await admin("/generate_link", "POST", { type: "recovery", email, redirect_to: `${WEB}/reset-password` });
  if (!g.ok) throw new Error(`generate_link ${g.status}`);
  const link = (await g.json()).action_link;
  console.log("recovery link generated, redirect_to:", new URL(link).searchParams.get("redirect_to"));

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(link, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/reset-password/, { timeout: 30000 });
  console.log("landed on:", new URL(page.url()).pathname);
  const form = page.locator("[data-reset-form]");
  const state = page.locator("[data-reset-state]");
  await Promise.race([form.waitFor({ timeout: 30000 }), state.waitFor({ timeout: 30000 })]);
  if (await state.count()) {
    console.log("FAIL: the page shows state", await state.getAttribute("data-reset-state"));
    await page.screenshot({ path: `${OUT}/reset-fail.png` });
  } else {
    await page.waitForFunction(() => !location.hash.includes("access_token"), null, { timeout: 15000 });
    console.log("token taken off the address bar:", !page.url().includes("access_token"));
    await page.screenshot({ path: `${OUT}/reset-form-live.png` });
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("Type it again").fill(next);
    await page.getByRole("button", { name: "Save the new password" }).click();
    await page.waitForURL(/\/app/, { timeout: 30000 });
    console.log("after saving, the page went to:", new URL(page.url()).pathname);
    await page.screenshot({ path: `${OUT}/reset-after-live.png` });
  }
  await browser.close();

  const t = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: next }),
  });
  console.log("signs in with the NEW password:", t.ok);
  const o = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: first }),
  });
  console.log("the OLD password is refused:", !o.ok);
} finally {
  if (userId) {
    const d = await admin(`/users/${userId}`, "DELETE");
    console.log("throwaway user deleted:", d.ok);
  }
}
