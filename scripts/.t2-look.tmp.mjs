// Scratch (untracked): capture the T2 console states at 1440 and 380.
//   teacher  = the demo teacher, who holds BSCPE - 4
//   none     = a teacher who holds no class
//   admin    = an admin holding no class, reading the demo teacher's class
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
const WHO = {
  teacher: tok("dddddddd-0000-4000-8000-000000000001", "teacher"),
  none: tok("eeeeeeee-0000-4000-8000-000000000001", "teacher"),
  admin: tok("eeeeeeee-0000-4000-8000-000000000002", "admin"),
};
const S006 = "dddddddd-1111-4000-8000-000000000006";
const OUT = "design/templates/console/class-scope";

// [persona, route, file, wait selector, extra]
const SHOTS = [
  ["teacher", "/students", "students-teacher", "[data-student]"],
  ["none", "/students", "students-none", "[data-no-class]"],
  ["admin", "/students", "students-admin", "[data-read-only]"],
  ["admin", `/students/${S006}`, "record-admin", "[data-record-facts]"],
  ["teacher", "/locks", "locks-teacher", "[data-lock]"],
  ["none", "/locks", "locks-none", "[data-no-class]"],
  ["teacher", "/live", "live-teacher", "[data-question]"],
  ["teacher", "/assessments", "assessments-teacher", "[data-counts]"],
  ["admin", "/assessments", "assessments-admin", "[data-counts]"],
  ["none", "/gradebook", "gradebook-none", "[data-no-class]"],
];

const only = process.argv[2];
const browser = await chromium.launch();
for (const [w, h, suffix] of [[1440, 900, ""], [380, 844, "-380"]]) {
  for (const [who, route, file, waitFor] of SHOTS) {
    if (only && !file.includes(only)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), WHO[who]);
    await page.goto(`${URL}${route}`, { waitUntil: "domcontentloaded" });
    try {
      await page.locator(waitFor).first().waitFor({ timeout: 15000 });
    } catch {
      console.log(`!! ${file}${suffix}: ${waitFor} never appeared`);
    }
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${file}${suffix}.png` });
    await ctx.close();
  }
}
await browser.close();
console.log("done");
