// Scratch (gitignored): T2's data step on the deployment, ruled by the instructor 15 Oct 2026 ("Give them to the
// admin now"). One transaction: BSECE-4A gets its CPE 412 class, the unheld TEST-SITTING class goes to the admin.
// Audited as a SYSTEM entry (actor null): no person pressed this, so no person's name goes on it.
import { readFileSync } from "node:fs";
import pg from "pg";
const env = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
const url = env.SUPABASE_DB_SESSION;
if (!url?.includes("ddvxkbcelpqydnjkffdr")) { console.log("not the deployment; refusing"); process.exit(1); }
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
const reason = "T2 rollout (instructor ruling 15 Oct 2026): every class must be held before teachers are scoped to their classes; given to the admin, reassign on Teachers";
try {
  await c.query("begin");
  const admin = (await c.query("select id from profiles where role = 'admin' and deleted_at is null")).rows;
  if (admin.length !== 1) throw new Error(`expected one admin, found ${admin.length}`);
  const a = admin[0].id;
  const made = await c.query(
    `insert into classes (section_id, subject_code, teacher_id, term)
     select s.id, 'CPE 412', $1, s.term from sections s
      where s.code = 'BSECE-4A' and not exists (select 1 from classes c where c.section_id = s.id)
     returning id::text, (select code from sections where id = section_id) as code`, [a]);
  const given = await c.query(
    `update classes c set teacher_id = $1 from sections s
      where s.id = c.section_id and c.teacher_id is null and s.code = 'TEST-SITTING'
     returning c.id::text, s.code`, [a]);
  for (const r of [...made.rows, ...given.rows]) {
    await c.query(
      `insert into audit_log (actor_id, action, target_type, target_id, payload) values (null, 'admin.class_assign', 'class', $1, $2)`,
      [r.id, JSON.stringify({ reason, section: r.code, subject: "CPE 412", teacherId: a })]);
  }
  await c.query("commit");
  console.log("created", made.rows.map((r) => r.code), "assigned", given.rows.map((r) => r.code));
} catch (e) {
  await c.query("rollback");
  console.log("rolled back:", e.message);
  process.exitCode = 1;
}
const left = await c.query(`select s.code from sections s join classes c on c.section_id = s.id where c.teacher_id is null`);
console.log("classes with no teacher:", left.rows.map((r) => r.code));
await c.end();
