// Scratch (gitignored): the real profile-images bucket, through the deployed API, with throwaway
// accounts in TEST sections. `node scripts/.bucket-e2e.tmp.mjs` runs it; `... --cleanup` only cleans.
// Prints results, never a key or a token. Refuses to run unless the project ref is the deployment's.
import { readFileSync } from "node:fs";
import pg from "pg";
import { chromium } from "@playwright/test";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
  }),
);
const REF = "ddvxkbcelpqydnjkffdr";
if (!env.SUPABASE_URL?.includes(REF) || !env.SUPABASE_DB_SESSION?.includes(REF)) {
  console.log("REFUSING: the root .env does not name the deployment's project");
  process.exit(1);
}
console.log("project ref checked:", REF);

const API = "https://octa-api-noq2.onrender.com";
const SB = env.SUPABASE_URL.replace(/\/$/, "");
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const ANON = env.SUPABASE_ANON_KEY;
const PW = "Tp!" + Math.random().toString(36).slice(2, 12) + "Zz9";

const db = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await db.connect();

const WHO = [
  { key: "A", email: "testpic-a@example.com", role: "student", sid: "TESTPIC-1", sec: "TEST-PROFILES-A", name: "Test Picture A" },
  { key: "B", email: "testpic-b@example.com", role: "student", sid: "TESTPIC-2", sec: "TEST-PROFILES-A", name: "Test Picture B" },
  { key: "C", email: "testpic-c@example.com", role: "student", sid: "TESTPIC-3", sec: "TEST-PROFILES-B", name: "Test Picture C" },
  { key: "T", email: "testpic-t@example.com", role: "teacher", sid: null, sec: null, name: "Test Picture Teacher" },
];

const admin = (path, init = {}) =>
  fetch(`${SB}${path}`, { ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json", ...init.headers } });

async function listObjects(prefix) {
  const r = await admin(`/storage/v1/object/list/profile-images`, { method: "POST", body: JSON.stringify({ prefix, limit: 100 }) });
  return r.ok ? await r.json() : [];
}

async function cleanup(ids) {
  console.log("-- cleanup");
  const users = ids ?? (await db.query(`select id from auth.users where email like 'testpic-%@example.com'`)).rows.map((r) => r.id);
  // the bucket first
  for (const id of users) {
    const objs = await listObjects(id);
    const paths = objs.map((o) => `${id}/${o.name}`);
    if (paths.length) {
      const r = await admin(`/storage/v1/object/profile-images`, { method: "DELETE", body: JSON.stringify({ prefixes: paths }) });
      console.log("removed objects for a test user:", paths.length, r.status);
    }
  }
  // every table that points at a test user (not audit_log: append-only, and it is the evidence)
  const fks = (await db.query(
    `select distinct tc.table_name, kcu.column_name
       from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
       join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
      where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'
        and ((ccu.table_name = 'profiles' and ccu.column_name = 'id') or (ccu.table_schema = 'public' and ccu.table_name = 'profiles'))
        and tc.table_name not in ('audit_log','profiles')`,
  )).rows;
  for (const id of users) {
    for (const { table_name, column_name } of fks) {
      try { await db.query(`delete from "${table_name}" where "${column_name}" = $1`, [id]); } catch (e) { console.log("  skip", table_name, column_name, e.message.slice(0, 70)); }
    }
  }
  // chat rows, notifications etc. keyed to auth.users directly
  const afks = (await db.query(
    `select distinct tc.table_name, kcu.column_name
       from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
       join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
      where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public' and ccu.table_schema = 'auth' and ccu.table_name = 'users'
        and tc.table_name not in ('audit_log','profiles')`,
  )).rows;
  for (const id of users) {
    for (const { table_name, column_name } of afks) {
      try { await db.query(`delete from "${table_name}" where "${column_name}" = $1`, [id]); } catch (e) { console.log("  skip", table_name, column_name, e.message.slice(0, 70)); }
    }
  }
  await db.query(`update student_directory set claimed_by = null where student_id like 'TESTPIC-%'`);
  for (const id of users) {
    const audited = (await db.query(`select count(*)::int n from audit_log where actor_id = $1`, [id])).rows[0].n;
    if (audited > 0) {
      // audit_log is append-only and references auth.users: this account stays, soft-deleted and banned (V-20).
      await db.query(`update profiles set deleted_at = now(), avatar_path = null where id = $1`, [id]);
      await admin(`/auth/v1/admin/users/${id}`, { method: "PUT", body: JSON.stringify({ ban_duration: "876000h" }) });
      console.log("kept (audit rows exist), soft-deleted and banned:", audited, "audit row(s)");
      continue;
    }
    await db.query(`delete from profiles where id = $1`, [id]);
    const r = await admin(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
    console.log("deleted a test auth user:", r.status);
  }
  await db.query(`delete from student_directory where student_id like 'TESTPIC-%'`);
  await db.query(`delete from sections where code like 'TEST-PROFILES-%'`);
  const left = (await db.query(`select (select count(*) from auth.users where email like 'testpic-%@example.com')::int users, (select count(*) from sections where code like 'TEST-PROFILES-%')::int sections, (select count(*) from student_directory where student_id like 'TESTPIC-%')::int dir`)).rows[0];
  console.log("left behind:", JSON.stringify(left));
}

if (process.argv.includes("--cleanup")) {
  await cleanup();
  await db.end();
  process.exit(0);
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`);
};

const ids = {};
const tokens = {};
try {
  await cleanup(); // a previous half-run
  console.log("-- setup");
  const secs = {};
  for (const code of ["TEST-PROFILES-A", "TEST-PROFILES-B"]) {
    secs[code] = (await db.query(`insert into sections (code, term) values ($1, 'TEST') returning id`, [code])).rows[0].id;
  }
  for (const w of WHO) {
    const r = await admin(`/auth/v1/admin/users`, {
      method: "POST",
      body: JSON.stringify({
        email: w.email, password: PW, email_confirm: true,
        app_metadata: { role: w.role, ...(w.sid ? { student_id: w.sid } : {}) },
        user_metadata: { full_name: w.name },
      }),
    });
    if (!r.ok) throw new Error(`create ${w.key}: ${r.status} ${(await r.text()).slice(0, 120)}`);
    ids[w.key] = (await r.json()).id;
    if (w.sid) await db.query(`insert into student_directory (student_id, full_name, section_id, status, claimed_by, claimed_at) values ($1,$2,$3,'claimed',$4,now())`, [w.sid, w.name, secs[w.sec], ids[w.key]]);
    await db.query(`insert into profiles (id, student_id, full_name, section_id, role) values ($1,$2,$3,$4,$5)`, [ids[w.key], w.sid, w.name, w.sec ? secs[w.sec] : null, w.role]);
    const t = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email: w.email, password: PW }) });
    if (!t.ok) throw new Error(`sign in ${w.key}: ${t.status}`);
    tokens[w.key] = (await t.json()).access_token;
  }
  console.log("four throwaway accounts, two TEST sections, signed in");

  const call = (who, path, init = {}) =>
    fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${tokens[who]}`, ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });

  // a real WebP, made by a browser canvas
  const browser = await chromium.launch();
  const pg1 = await browser.newPage();
  const webpB64 = await pg1.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 512;
    const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 512, 512);
    gr.addColorStop(0, "#1b3a5c"); gr.addColorStop(1, "#e08a3c"); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#f3d9b1"; g.beginPath(); g.arc(256, 220, 120, 0, 7); g.fill();
    const blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.8));
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (const b of buf) s += String.fromCharCode(b); return btoa(s);
  });
  await browser.close();
  const webp = Buffer.from(webpB64, "base64");
  check("the browser made a real WebP", webp.subarray(0, 4).toString("latin1") === "RIFF" && webp.subarray(8, 12).toString("latin1") === "WEBP", `${webp.length} bytes`);

  console.log("-- A uploads");
  let r = await call("A", "/api/v1/profile");
  const prof0 = await r.json();
  check("the deployment has pictures switched on", r.status === 200 && prof0.pictures === true, `status ${r.status}`);
  r = await call("A", "/api/v1/profile/avatar/upload", { method: "POST", body: JSON.stringify({ bytes: webp.length }) });
  const up = await r.json();
  check("a signed upload is issued for A's own folder", r.status === 201 && up.path.startsWith(`${ids.A}/`) && up.path.endsWith(".webp"));
  r = await fetch(up.uploadUrl, { method: "PUT", headers: { "content-type": "image/webp", "x-upsert": "false" }, body: webp });
  check("the bucket accepts the WebP on the signed URL", r.ok, `status ${r.status}`);
  r = await call("A", "/api/v1/profile/avatar", { method: "PUT", body: JSON.stringify({ path: up.path }) });
  const set = await r.json();
  check("the picture is recorded; A's own profile shows a signed link", r.status === 200 && set.hasPicture === true && typeof set.avatar?.url === "string", `status ${r.status}`);
  const own = await fetch(set.avatar.url);
  const ownBytes = Buffer.from(await own.arrayBuffer());
  check("A's signed link returns the same bytes that were uploaded", own.status === 200 && ownBytes.equals(webp));

  console.log("-- the bytes check on a real, wrong file");
  r = await call("A", "/api/v1/profile/avatar/upload", { method: "POST", body: JSON.stringify({ bytes: 2000 }) });
  const up2 = await r.json();
  const fake = Buffer.concat([Buffer.from("this is not a webp, it only says so"), Buffer.alloc(2000, 1)]);
  r = await fetch(up2.uploadUrl, { method: "PUT", headers: { "content-type": "image/webp", "x-upsert": "false" }, body: fake });
  check("the bucket takes a file that lies about its type (as designed: it trusts the header)", r.ok, `status ${r.status}`);
  r = await call("A", "/api/v1/profile/avatar", { method: "PUT", body: JSON.stringify({ path: up2.path }) });
  check("the API refuses to record it (first bytes are not WebP) and removes it", r.status === 400, `status ${r.status}`);
  const listed = (await listObjects(ids.A)).map((o) => o.name);
  check("the refused file is gone from the bucket; A's real picture is still there", listed.length === 1 && up.path.endsWith(listed[0]), `${listed.length} object(s)`);
  r = await call("A", "/api/v1/profile/avatar", { method: "PUT", body: JSON.stringify({ path: `${ids.B}/00000000-0000-4000-8000-000000000000.webp` }) });
  check("A cannot record a path in B's folder", r.status === 400, `status ${r.status}`);
  r = await call("A", "/api/v1/profile/avatar/upload", { method: "POST", body: JSON.stringify({ bytes: 2000 }) });
  const up3 = await r.json();
  r = await fetch(up3.uploadUrl, { method: "PUT", headers: { "content-type": "image/webp", "x-upsert": "false" }, body: Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(400 * 1024, 1)]) });
  check("the bucket itself refuses a file over 300 KB", r.status >= 400, `status ${r.status}`);

  console.log("-- who sees it");
  r = await call("A", "/api/v1/chat/rooms");
  const rooms = await r.json();
  const roomA = rooms.rooms?.find((x) => x.kind === "section");
  check("A has a section room", r.status === 200 && !!roomA, `status ${r.status}`);
  r = await call("A", `/api/v1/chat/rooms/${roomA.id}/messages`, { method: "POST", body: JSON.stringify({ body: "test message with a face", mentions: [] }) });
  check("A posts in the room", r.status === 201, `status ${r.status}`);
  r = await call("B", `/api/v1/chat/rooms/${roomA.id}`);
  const thread = await r.json();
  const fromA = thread.messages?.find((m) => m.author?.id === ids.A);
  check("classmate B sees A's picture as a signed link in the chat", r.status === 200 && typeof fromA?.author?.avatar?.url === "string", `status ${r.status}`);
  const bView = await fetch(fromA.author.avatar.url);
  const bBytes = Buffer.from(await bView.arrayBuffer());
  check("B's signed download returns A's WebP", bView.status === 200 && bBytes.equals(webp));
  check("B is not offered Remove on A's picture", fromA.author.avatar.removable === false);
  r = await call("C", `/api/v1/chat/rooms/${roomA.id}`);
  check("student C (other section) cannot read A's room, so cannot get the link", r.status === 403 || r.status === 404, `status ${r.status}`);
  r = await call("C", `/api/v1/profiles/${ids.A}/avatar`, { method: "DELETE", body: JSON.stringify({ reason: "should be refused" }) });
  check("student C cannot remove A's picture", r.status === 403, `status ${r.status}`);
  r = await call("B", `/api/v1/profiles/${ids.A}/avatar`, { method: "DELETE", body: JSON.stringify({ reason: "should be refused" }) });
  check("classmate B cannot remove A's picture", r.status === 403, `status ${r.status}`);
  r = await fetch(`${SB}/storage/v1/object/public/profile-images/${up.path}`);
  check("the object has no public URL", r.status >= 400, `status ${r.status}`);
  r = await fetch(`${SB}/storage/v1/object/profile-images/${up.path}`, { headers: { apikey: ANON, authorization: `Bearer ${tokens.B}` } });
  check("a signed-in student cannot read the object straight from storage", r.status >= 400, `status ${r.status}`);

  console.log("-- the teacher's removal");
  r = await call("T", `/api/v1/console/students/${ids.A}`);
  const rec = await r.json();
  check("the teacher sees A's picture as removable", r.status === 200 && rec.student?.avatar?.removable === true && typeof rec.student.avatar.url === "string", `status ${r.status}`);
  r = await call("T", `/api/v1/profiles/${ids.A}/avatar`, { method: "DELETE", body: JSON.stringify({ reason: "TEST: removal check" }) });
  check("the teacher removes it with a reason", r.status === 200, `status ${r.status}`);
  const after = await (await call("A", "/api/v1/profile")).json();
  check("A is told: no picture, removedAt set", after.hasPicture === false && typeof after.removedAt === "string");
  check("the file is gone from the bucket", (await listObjects(ids.A)).length === 0);
  const aud = (await db.query(`select payload from audit_log where action = 'profile.avatar.removed' and actor_id = $1 and target_id = $2`, [ids.T, ids.A])).rows;
  check("the removal is in the audit log, with the reason", aud.length === 1 && aud[0].payload.reason === "TEST: removal check");
  r = await call("T", `/api/v1/profiles/${ids.A}/avatar`, { method: "DELETE", body: JSON.stringify({ reason: "again" }) });
  check("a second removal says there is nothing to remove", r.status === 404, `status ${r.status}`);
} catch (e) {
  console.log("ERROR:", e.message);
  results.push(false);
} finally {
  await cleanup(Object.keys(ids).length ? Object.values(ids) : undefined);
  await db.end();
}
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
