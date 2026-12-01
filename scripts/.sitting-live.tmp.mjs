// scratch, untracked: verify ruling 4 (leaving a paper submits it) ON THE DEPLOYMENT
// in a real browser (instructor, 7 Oct 2026: one throwaway student; void its
// attempts and soft-delete it afterwards). Phases:
//   node scripts/.sitting-live.tmp.mjs setup      one student in section TEST-SITTING, stage 00 read
//   node scripts/.sitting-live.tmp.mjs fullscreen Start Stage 01 Check, leave full screen  (1440)
//   node scripts/.sitting-live.tmp.mjs reload     Start Stage 01 Check, reload mid-paper    (380)
//   node scripts/.sitting-live.tmp.mjs record     what the deployment recorded
//   node scripts/.sitting-live.tmp.mjs cleanup    void its attempts, soft-delete, ban sign-in, audit
// Reads the root .env; prints no secret. The password lives in the scratchpad state file only.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import pg from "pg";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }),
);
if (!env.SUPABASE_DB_SESSION.includes("ddvxkbcelpqydnjkffdr")) throw new Error("not the deployment's project");
const SB = env.SUPABASE_URL.replace(/\/$/, "");
const SRK = env.SUPABASE_SERVICE_ROLE_KEY;
const API = "https://octa-api-noq2.onrender.com";
const WEB = "https://octa-web-dusky.vercel.app";
const STATE = process.env.SIT_STATE;
if (!STATE) throw new Error("set SIT_STATE to a scratchpad file path");
const OUT = process.env.SIT_OUT ?? ".";
const SECTION = "TEST-SITTING";
const P = { sid: "TEST-SITTING-01", name: "Sitting Tester", email: "octa-sitting-test@example.com" };

const db = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await db.connect();
const admin = (path, method, body) =>
  fetch(`${SB}/auth/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

async function setup() {
  const { rows: sec } = await db.query(
    `insert into sections (code, term) values ($1, '2026-1') on conflict (code) do update set code = excluded.code returning id`, [SECTION]);
  const sectionId = sec[0].id;
  const password = randomBytes(18).toString("base64url");
  await db.query(
    `insert into student_directory (student_id, full_name, section_id, status) values ($1, $2, $3, 'unclaimed')
     on conflict (student_id) do nothing`, [P.sid, P.name, sectionId]);
  const res = await admin("/users", "POST", { email: P.email, password, email_confirm: true, app_metadata: { role: "student", student_id: P.sid } });
  if (!res.ok) throw new Error(`createUser: ${res.status}`);
  const { id } = await res.json();
  await db.query(`update student_directory set status = 'claimed', claimed_by = $1, claimed_at = now() where student_id = $2`, [id, P.sid]);
  await db.query(`insert into profiles (id, student_id, full_name, section_id, role) values ($1, $2, $3, $4, 'student')`, [id, P.sid, P.name, sectionId]);
  writeFileSync(STATE, JSON.stringify({ sectionId, id, password }));
  console.log("setup: section", SECTION, "and one student created");

  // Stage 00 is orientation: reading it unlocks 01. Through the deployed API, as the student.
  const tok = await token(password);
  const read = await fetch(`${API}/api/v1/stages/00/read`, { method: "POST", headers: { authorization: `Bearer ${tok}` } });
  console.log("POST /stages/00/read:", read.status);
  const st = await (await fetch(`${API}/api/v1/stages`, { headers: { authorization: `Bearer ${tok}` } })).json();
  const s01 = (st.stages ?? st).find?.((s) => s.id === "01");
  console.log("stage 01 as the student sees it:", JSON.stringify(s01 && { id: s01.id, unlocked: s01.unlocked, locked: s01.locked, state: s01.state }));
}

async function token(password) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: P.email, password }),
  });
  if (!r.ok) throw new Error(`sign-in: ${r.status}`);
  return (await r.json()).access_token;
}

async function stage01Check() {
  const { rows } = await db.query(`select id from assessments where title = 'Stage 01 Check'`);
  return rows[0].id;
}

/** Sign in on the live site, open Stage 01 Check, press Start, see a question. */
async function sit(width, height) {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const submits = [];
  page.on("request", (r) => { if (/\/attempts\/[0-9a-f-]{36}\/submit$/.test(r.url())) submits.push(r.postData() ?? ""); });
  page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
  await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#identifier").fill(P.email);
  await page.locator("#password").fill(state.password);
  await page.locator("button[type=submit]").click();
  await page.waitForURL(/\/app/, { timeout: 90000 });
  const a = await stage01Check();
  await page.goto(`${WEB}/app/stage/01/check?a=${a}&t=${encodeURIComponent("Stage 01 Check")}`, { waitUntil: "domcontentloaded" });
  const start = page.getByRole("button", { name: "Start the paper", exact: true });
  await start.waitFor({ timeout: 90000 });
  await page.screenshot({ path: `${OUT}/live-prompt-${width}.png` });
  await start.click();
  await page.locator("main").getByText(/Question \d+ of \d+/).first().waitFor({ timeout: 90000 });
  const fs = await page.evaluate(() => !!document.fullscreenElement);
  console.log("Start pressed; a question is on screen; in full screen:", fs);
  await page.screenshot({ path: `${OUT}/live-sitting-${width}.png` });
  return { browser, page, submits };
}

async function fullscreen() {
  const { browser, page, submits } = await sit(1440, 900);
  const t = Date.now();
  await page.evaluate(() => document.exitFullscreen());
  await page.locator("[data-score]").waitFor({ timeout: 60000 });
  console.log("result shown", Date.now() - t, "ms after leaving full screen");
  console.log("the page says:", (await page.locator("[data-left]").innerText()).replace(/\s+/g, " "));
  console.log("data-left:", await page.locator("[data-left]").getAttribute("data-left"));
  console.log("submit bodies:", JSON.stringify(submits));
  console.log("a question still on screen:", await page.locator("main").getByText(/Question \d+ of \d+/).count());
  await page.screenshot({ path: `${OUT}/live-left-fullscreen-1440.png`, fullPage: true });
  await browser.close();
}

async function reload() {
  const { browser, page, submits } = await sit(380, 800);
  page.on("dialog", (d) => { console.log("dialog before reload:", d.type()); void d.accept(); });
  if (process.env.SIT_ANSWER) {
    // Record one answer first, so the review can say "You answered".
    await page.locator("main input[type=radio]").first().check();
    await page.getByRole("button", { name: "Record answer", exact: true }).click();
    await page.waitForTimeout(3000);
  }
  await page.reload();
  await page.locator("[data-score]").waitFor({ timeout: 90000 });
  console.log("after reload, the page says:", (await page.locator("[data-left]").innerText()).replace(/\s+/g, " "));
  console.log("data-left:", await page.locator("[data-left]").getAttribute("data-left"));
  console.log("Start offered again:", await page.getByRole("button", { name: "Start the paper", exact: true }).count());
  console.log("submit bodies:", JSON.stringify(submits));
  const li = await page.locator(".check-missed > li").count();
  const stems = await page.locator(".check-missed-stem").count();
  console.log(`review: ${li} questions listed, ${stems} with their question; "You answered" shown ${await page.getByText(/You answered/).count()}x`);
  await page.screenshot({ path: `${OUT}/live-reloaded-380${process.env.SIT_ANSWER ? "-fixed" : ""}.png`, fullPage: true });
  await browser.close();
}

async function record() {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const { rows } = await db.query(
    `select left(a.id::text, 8) id, a.status, a.score, a.started_at, a.submitted_at,
            (select string_agg(e.kind, ', ' order by e.id) from attempt_events e where e.attempt_id = a.id) events,
            (select count(*)::int from attempt_items i where i.attempt_id = a.id) items,
            (select count(*)::int from responses r where r.attempt_id = a.id) answers
       from attempts a where a.user_id = $1 order by a.started_at`, [state.id]);
  for (const r of rows) console.log(JSON.stringify(r));
}

async function cleanup() {
  if (!existsSync(STATE)) { console.log("no state"); return; }
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  await db.query("begin");
  const { rows: voided } = await db.query(
    `update attempts set status = 'voided' where user_id = $1 and status <> 'voided' returning id`, [state.id]);
  await db.query(`update profiles set deleted_at = now() where id = $1`, [state.id]);
  await db.query(`update student_directory set status = 'disabled' where student_id = $1`, [P.sid]);
  await db.query(
    `insert into audit_log (actor_id, action, target_type, target_id, payload) values (null, 'student.soft_delete', 'profile', $1, $2)`,
    [state.id, JSON.stringify({
      reason: "Throwaway account for verifying ruling 4 (leaving a paper submits it) on the deployment, instructor-approved 7 Oct 2026. Attempts voided, profile soft-deleted (V-20), sign-in banned.",
      section: SECTION, student_id: P.sid, voided_attempts: voided.map((v) => v.id),
    })]);
  await db.query("commit");
  const ban = await admin(`/users/${state.id}`, "PUT", { ban_duration: "876000h" });
  console.log("voided:", voided.length, "attempts; profile soft-deleted; sign-in banned:", ban.status);
  const { rows: left } = await db.query(
    `select (select count(*) from profiles where id = $1 and deleted_at is null)::int live_profile,
            (select count(*) from attempts where user_id = $1 and status <> 'voided')::int unvoided`, [state.id]);
  console.log("left counting:", JSON.stringify(left[0]));
}

/** Wait until the deployed API returns `answered` on GET /attempts/:id (b7bcede is live). */
async function probe() {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const { rows } = await db.query(`select id from attempts where user_id = $1 limit 1`, [state.id]);
  const tok = await token(state.password);
  for (let i = 0; i < 60; i++) {
    const r = await fetch(`${API}/api/v1/attempts/${rows[0].id}`, { headers: { authorization: `Bearer ${tok}` } }).catch(() => null);
    const body = r ? await r.json().catch(() => ({})) : {};
    if ("answered" in body) { console.log("new API live after", i * 20, "s"); return; }
    await new Promise((res) => setTimeout(res, 20000));
  }
  console.log("still the old API after 20 min");
}

const phase = process.argv[2];
try {
  if (phase === "probe") await probe();
  else if (phase === "setup") await setup();
  else if (phase === "fullscreen") await fullscreen();
  else if (phase === "reload") await reload();
  else if (phase === "record") await record();
  else if (phase === "cleanup") await cleanup();
  else console.log("phase: setup | fullscreen | reload | record | cleanup");
} finally {
  await db.end();
}
