// Scratch: version 01-structure-hierarchy-order on the deployment, as POST /items/:id/version does.
import { readFileSync } from "node:fs";
import pg from "pg";
const env = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
const url = env.SUPABASE_DB_SESSION;
if (!url?.includes("ddvxkbcelpqydnjkffdr")) { console.log("refusing: not the deployment"); process.exit(1); }
const [SLUG, CHANGES, REASON] = [process.argv[2], JSON.parse(process.argv[3]), process.argv[4]];
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  await c.query("begin");
  const { rows } = await c.query("select * from items where slug = $1 and status = 'live' for update", [SLUG]);
  if (rows.length !== 1) throw new Error(`expected one live row, found ${rows.length}`);
  const o = rows[0];
  const v = Number((await c.query("select coalesce(max(version),0)+1 v from items where family_id=$1", [o.family_id])).rows[0].v);
  const ins = await c.query(
    `insert into items (family_id, slug, stage_id, objective_id, type, status, version, bloom, target_difficulty,
       stem_template, params_schema, solver_ref, solver_version, tolerance, correct_spec, distractor_pool, rationale_template, author_id)
     values ($1,$2,$3,$4,$5::item_type,'review',$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14::jsonb,$15::jsonb,$16,null) returning id`,
    [o.family_id, o.slug, o.stage_id, o.objective_id, o.type, v, o.bloom, o.target_difficulty, CHANGES.stem ?? o.stem_template,
     o.params_schema === null ? null : JSON.stringify(o.params_schema), o.solver_ref, o.solver_version, o.tolerance,
     JSON.stringify(o.correct_spec), JSON.stringify(o.distractor_pool), CHANGES.rationale ?? o.rationale_template]);
  await c.query("update items set status = 'retired' where id = $1", [o.id]);
  await c.query(`insert into audit_log (actor_id, action, target_type, target_id, payload) values (null,'item.version','item',$1,$2)`,
    [ins.rows[0].id, JSON.stringify({ familyId: o.family_id, from: o.id, version: v, reason: REASON })]);
  await c.query("commit");
  console.log("version", v, "at review; v1 retired");
} catch (e) { await c.query("rollback"); console.log("rolled back:", e.message); process.exitCode = 1; }
await c.end();
