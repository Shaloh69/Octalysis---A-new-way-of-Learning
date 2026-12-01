// Scratch: the tour flag on the DEPLOYMENT, through the deployed API, with one throwaway student. Prints no secrets.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
  }),
);
const REF = "ddvxkbcelpqydnjkffdr";
if (!env.SUPABASE_URL?.includes(REF) || !env.SUPABASE_DB_SESSION?.includes(REF)) {
  console.log("REFUSING: not the deployment's project");
  process.exit(1);
}
const API = "https://octa-api-noq2.onrender.com";
const SB = env.SUPABASE_URL.replace(/\/$/, "");
const admin = (path, init = {}) =>
  fetch(`${SB}${path}`, { ...init, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json", ...init.headers } });
const db = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await db.connect();
const PW = "Tp!" + Math.random().toString(36).slice(2, 12) + "Zz9";
const email = "testtour-a@example.com";
let id = null;
const out = [];
const check = (n, ok, d = "") => { out.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  (" + d + ")" : ""}`); };
try {
  const sec = (await db.query(`select id from sections where code = 'TEST-PROFILES-A'`)).rows[0]?.id ?? null;
  const r = await admin(`/auth/v1/admin/users`, { method: "POST", body: JSON.stringify({ email, password: PW, email_confirm: true, app_metadata: { role: "student", student_id: "TESTTOUR-1" } }) });
  if (!r.ok) throw new Error("create " + r.status);
  id = (await r.json()).id;
  await db.query(`insert into student_directory (student_id, full_name, section_id, status, claimed_by, claimed_at) values ('TESTTOUR-1','Test Tour A',$1,'claimed',$2,now())`, [sec, id]);
  await db.query(`insert into profiles (id, student_id, full_name, section_id, role) values ($1,'TESTTOUR-1','Test Tour A',$2,'student')`, [id, sec]);
  const t = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY, "content-type": "application/json" }, body: JSON.stringify({ email, password: PW }) });
  const token = (await t.json()).access_token;
  const call = (path, init = {}) => fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${token}` } });
  let p = await (await call("/api/v1/profile")).json();
  check("the deployed GET /profile carries tourSeenAt, null for a new account", p.tourSeenAt === null && "tourSeenAt" in p);
  const res = await call("/api/v1/profile/tour", { method: "POST" });
  const marked = await res.json();
  check("POST /profile/tour marks it", res.status === 200 && typeof marked.tourSeenAt === "string", `status ${res.status}`);
  const again = await (await call("/api/v1/profile/tour", { method: "POST" })).json();
  check("a second call does not move it", again.tourSeenAt === marked.tourSeenAt);
  p = await (await call("/api/v1/profile")).json();
  check("a fresh read says the account has had it", p.tourSeenAt === marked.tourSeenAt);
  const anon = await fetch(`${API}/api/v1/profile/tour`, { method: "POST" });
  check("no token, no flag", anon.status === 401, `status ${anon.status}`);
} catch (e) {
  console.log("ERROR:", e.message);
  out.push(false);
} finally {
  if (id) {
    await db.query(`update student_directory set claimed_by = null where student_id = 'TESTTOUR-1'`);
    await db.query(`delete from profiles where id = $1`, [id]);
    await db.query(`delete from student_directory where student_id = 'TESTTOUR-1'`);
    const d = await admin(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
    console.log("throwaway account deleted:", d.status);
  }
  const left = (await db.query(`select count(*)::int n from auth.users where email = 'testtour-a@example.com'`)).rows[0].n;
  console.log("left behind:", left);
  await db.end();
}
console.log(`${out.filter(Boolean).length} of ${out.length} checks passed`);
