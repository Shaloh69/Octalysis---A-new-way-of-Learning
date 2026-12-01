// scratch: look at /app/profile at both widths, in three states (8 Oct 2026). Not a spec.
// usage: node scripts/.profile-look.tmp.mjs [out-prefix]
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { installPictureStandIn, makePhoto } from "../design/specs/_profile-fixture.ts";

const SECRET = process.env.SUPABASE_JWT_SECRET ?? "test-secret-at-least-32-characters-long-000000";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function mint(studentId) {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ sub: `dddddddd-1111-4000-8000-000000000${studentId}`, email: `232129${studentId}@example.com`, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, app_metadata: { role: "student", student_id: `232129${studentId}` } });
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
}
const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/56cf73e2-23a7-474a-b368-971da759839a/scratchpad";
const prefix = process.argv[2] ?? "prof";
const browser = await chromium.launch();
for (const width of [1440, 380]) {
  const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 800 } });
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), mint("006"));
  page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") console.log("console.error:", m.text().slice(0, 200)); });
  const s = await installPictureStandIn(page);
  await page.goto("http://localhost:5185/app/profile", { waitUntil: "domcontentloaded" });
  await page.locator("[data-profile] .prof-ring").waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${dir}/${prefix}-${width}-1-idle.png`, fullPage: true });

  const photo = await makePhoto(page);
  await page.locator('[data-profile] input[type=file]').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: photo });
  await page.locator("[data-cropper]").waitFor();
  await page.locator(".avatar-cropper-zoom input").fill("1.6");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/${prefix}-${width}-2-crop.png`, fullPage: true });

  await page.getByRole("button", { name: "Use this picture" }).click();
  await page.locator("[data-profile] .prof-ring").waitFor();
  await page.waitForTimeout(800);
  console.log(width, "uploads:", s.uploads.length, "bytes:", s.uploads[0]?.length, "signed:", s.signed);
  await page.screenshot({ path: `${dir}/${prefix}-${width}-3-set.png`, fullPage: true });

  s.picture = false;
  s.removedAt = new Date().toISOString();
  await page.reload();
  await page.locator("[data-profile] .prof-ring").waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/${prefix}-${width}-4-removed.png`, fullPage: true });
  await page.close();
}
await browser.close();
