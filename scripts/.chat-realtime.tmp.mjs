// scratch, untracked: verify the class chat's Realtime path against the DEPLOYMENT
// (instructor, 6 Oct 2026: "create 2 test accounts"). Phases:
//   node scripts/.chat-realtime.tmp.mjs setup     two students in a TEST-CHAT section
//   node scripts/.chat-realtime.tmp.mjs verify    supabase-js + two browsers
//   node scripts/.chat-realtime.tmp.mjs cleanup   remove every row and account it made
// Reads the root .env; prints no secret. Passwords live in the scratchpad only.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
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
const STATE = process.env.CHAT_RT_STATE;
if (!STATE) throw new Error("set CHAT_RT_STATE to a scratchpad file path");
const OUT = process.env.CHAT_RT_OUT ?? ".";
const SECTION = "TEST-CHAT";
const people = [
  { sid: "TEST-CHAT-01", name: "Realtime Tester One", email: "octa-chat-test-1@example.com" },
  { sid: "TEST-CHAT-02", name: "Realtime Tester Two", email: "octa-chat-test-2@example.com" },
];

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
  const state = { sectionId, users: [] };
  for (const p of people) {
    const password = randomBytes(18).toString("base64url");
    await db.query(
      `insert into student_directory (student_id, full_name, section_id, status) values ($1, $2, $3, 'unclaimed')
       on conflict (student_id) do nothing`, [p.sid, p.name, sectionId]);
    const res = await admin("/users", "POST", { email: p.email, password, email_confirm: true, app_metadata: { role: "student", student_id: p.sid } });
    if (!res.ok) throw new Error(`createUser ${p.sid}: ${res.status}`);
    const { id } = await res.json();
    await db.query(`update student_directory set status = 'claimed', claimed_by = $1, claimed_at = now() where student_id = $2`, [id, p.sid]);
    await db.query(`insert into profiles (id, student_id, full_name, section_id, role) values ($1, $2, $3, $4, 'student')`, [id, p.sid, p.name, sectionId]);
    state.users.push({ ...p, id, password });
  }
  writeFileSync(STATE, JSON.stringify(state));
  console.log("setup: section", SECTION, "and", state.users.length, "students created");
}

async function verify() {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const [A, B] = state.users;
  const sbjs = await import(pathToFileURL(resolve("apps/web/node_modules/@supabase/supabase-js/dist/index.mjs")).href)
    .catch(() => import(pathToFileURL(resolve("apps/web/node_modules/@supabase/supabase-js/dist/module/index.js")).href));
  const mk = () => sbjs.createClient(SB, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const ca = mk();
  const cb = mk();
  const sa = await ca.auth.signInWithPassword({ email: A.email, password: A.password });
  const sb = await cb.auth.signInWithPassword({ email: B.email, password: B.password });
  if (sa.error || sb.error) throw new Error("sign-in failed");
  const tokA = sa.data.session.access_token;
  const call = async (path, init = {}) => {
    const r = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${tokA}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
    return { status: r.status, body: await r.json().catch(() => null) };
  };

  // 1. supabase-js: B subscribes; A posts through the deployed API.
  const got = [];
  await cb.realtime.setAuth(sb.data.session.access_token);
  const ch = cb.channel("verify").on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, (e) => got.push({ at: Date.now(), e }));
  await new Promise((ok, no) => { ch.subscribe((s) => (s === "SUBSCRIBED" ? ok() : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? no(new Error(s)) : null)); setTimeout(() => no(new Error("join timeout")), 20000); });
  const rooms = await call("/api/v1/chat/rooms");
  const room = rooms.body.rooms.find((r) => r.kind === "section");
  const own = rooms.body.rooms.find((r) => r.kind === "direct");
  console.log("A's rooms:", rooms.status, rooms.body.rooms.map((r) => r.title).join(", "), "· attachments:", rooms.body.attachments);
  const t0 = Date.now();
  const sent = await call(`/api/v1/chat/rooms/${room.id}/messages`, { method: "POST", body: JSON.stringify({ body: `realtime check ${t0}`, mentions: [B.id] }) });
  console.log("A posted:", sent.status);
  for (let i = 0; i < 100 && !got.some((g) => g.e.new?.id === sent.body.id); i++) await new Promise((r) => setTimeout(r, 100));
  const hit = got.find((g) => g.e.new?.id === sent.body.id);
  console.log("B (section room) received the INSERT:", Boolean(hit), hit ? `${hit.at - t0} ms after the POST began` : "");

  // 2. Denial: A's PRIVATE thread must never reach B.
  const before = got.length;
  const priv = await call(`/api/v1/chat/rooms/${own.id}/messages`, { method: "POST", body: JSON.stringify({ body: `private ${t0}` }) });
  await new Promise((r) => setTimeout(r, 6000));
  const leaked = got.slice(before).some((g) => g.e.new?.id === priv.body.id);
  console.log("A posted privately:", priv.status, "· B received it:", leaked, "(must be false)");
  await cb.removeChannel(ch);

  // 3. Two browsers on the deployed student site: A sends, B's open page updates.
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 380, height: 844 } });
  const signIn = async (ctx, u) => {
    const p = await ctx.newPage();
    await p.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
    await p.locator("#identifier").fill(u.email);
    await p.locator("#password").fill(u.password);
    await p.locator("button[type=submit]").click();
    await p.waitForURL(/\/app/, { timeout: 60000 });
    await p.goto(`${WEB}/app/chat`, { waitUntil: "domcontentloaded" });
    await p.locator(".chat-msgs, .chat-empty").first().waitFor({ timeout: 90000 });
    return p;
  };
  const pa = await signIn(ctxA, A);
  const pb = await signIn(ctxB, B);
  let threadReads = 0;
  pb.on("request", (r) => { if (/\/api\/v1\/chat\/rooms\/[0-9a-f-]{36}$/.test(r.url())) threadReads++; });
  await pb.waitForTimeout(1500);
  const text = `Two browsers ${Date.now()}`;
  await pa.getByRole("combobox").fill(text);
  const t1 = Date.now();
  await pa.getByRole("combobox").press("Enter");
  await pb.locator(".chat-msg", { hasText: text }).waitFor({ timeout: 15000 });
  console.log("B's open page showed A's message", Date.now() - t1, "ms after Enter, no reload; thread reads by B since:", threadReads);
  await pb.screenshot({ path: `${OUT}/rt-b-380.png`, fullPage: true });

  // 4. An attachment through the deployed bucket, seen by B.
  await pa.locator(".chat-attach input[type=file]").setInputFiles("design/templates/web/chat/template-380.png");
  await pa.getByRole("combobox").fill("a screenshot");
  await pa.locator(".chat-send").click();
  const img = pb.locator(".chat-msg", { hasText: "a screenshot" }).locator("img.chat-media");
  await img.waitFor({ timeout: 20000 });
  await pb.waitForFunction((el) => el.complete && el.naturalWidth > 0, await img.elementHandle(), { timeout: 20000 });
  const src = await img.getAttribute("src");
  console.log("B sees the screenshot, loaded from a signed URL:", /\/storage\/v1\/object\/sign\/chat-attachments\//.test(src ?? ""));
  const anon = await fetch(src.replace(/\?.*$/, "").replace("/object/sign/", "/object/public/"));
  console.log("the same file without the signature answers:", anon.status, "(must not be 200)");
  await pa.screenshot({ path: `${OUT}/rt-a-1440.png` });
  await pb.screenshot({ path: `${OUT}/rt-b-380-file.png`, fullPage: true });
  await browser.close();
}

async function attach() {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const [A] = state.users;
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on("response", (r) => { if (/chat|storage/.test(r.url())) console.log(r.request().method(), r.status(), r.url().replace(/token=[^&]+/, "token=…").slice(0, 140)); });
  p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
  await p.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
  await p.locator("#identifier").fill(A.email);
  await p.locator("#password").fill(A.password);
  await p.locator("button[type=submit]").click();
  await p.waitForURL(/\/app/, { timeout: 60000 });
  await p.goto(`${WEB}/app/chat`, { waitUntil: "domcontentloaded" });
  await p.locator(".chat-msgs, .chat-empty").first().waitFor({ timeout: 90000 });
  await p.locator(".chat-attach input[type=file]").setInputFiles("design/templates/web/chat/template-380.png");
  await p.getByRole("combobox").fill("a screenshot, diagnosed");
  await p.locator(".chat-send").click();
  await p.waitForTimeout(8000);
  console.log("toasts:", await p.locator("[data-toaster]").innerText().catch(() => ""));
  await p.screenshot({ path: `${OUT}/rt-attach.png` });
  await browser.close();
}

async function cleanup() {
  if (!existsSync(STATE)) { console.log("no state"); return; }
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  const ids = state.users.map((u) => u.id);
  const { rows: paths } = await db.query(`select attachment_path from chat_messages where author_id = any($1::uuid[]) and attachment_path is not null`, [ids]);
  if (paths.length) {
    await fetch(`${SB}/storage/v1/object/chat-attachments`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: paths.map((p) => p.attachment_path) }),
    });
  }
  await db.query("begin");
  await db.query("alter table chat_messages disable trigger chat_messages_guard");
  await db.query(`delete from chat_messages where author_id = any($1::uuid[]) or room_id in (select id from chat_rooms where section_id = $2 or student_id = any($1::uuid[]))`, [ids, state.sectionId]);
  await db.query("alter table chat_messages enable trigger chat_messages_guard");
  await db.query(`delete from chat_members where user_id = any($1::uuid[])`, [ids]);
  await db.query(`delete from chat_rooms where section_id = $1 or student_id = any($2::uuid[])`, [state.sectionId, ids]);
  await db.query(`delete from profiles where id = any($1::uuid[])`, [ids]);
  await db.query(`delete from student_directory where student_id like 'TEST-CHAT-%'`);
  await db.query(`delete from sections where id = $1`, [state.sectionId]);
  await db.query("commit");
  for (const id of ids) {
    const r = await admin(`/users/${id}`, "DELETE");
    console.log("auth user removed:", r.status);
  }
  const { rows: left } = await db.query(
    `select (select count(*) from sections where code = $1)::int sections,
            (select count(*) from student_directory where student_id like 'TEST-CHAT-%')::int roster,
            (select count(*) from chat_messages where author_id = any($2::uuid[]))::int messages,
            (select count(*) from auth.users where email like 'octa-chat-test-%')::int users`, [SECTION, ids]);
  console.log("left behind:", JSON.stringify(left[0]));
}

const phase = process.argv[2];
try {
  if (phase === "setup") await setup();
  else if (phase === "verify") await verify();
  else if (phase === "cleanup") await cleanup();
  else if (phase === "attach") await attach();
  else console.log("phase: setup | verify | cleanup");
} finally {
  await db.end();
}
