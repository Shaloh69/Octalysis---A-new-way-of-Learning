// scratch: confirm the graded-moons addendum landed on the deployment. Prints no secrets.
import pg from "pg";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^["']|["']$/g, "")]),
);
const url = env.SUPABASE_DB_SESSION;
if (!url) throw new Error("no SUPABASE_DB_SESSION");
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
const q = async (label, sql) => console.log(label, JSON.stringify((await c.query(sql)).rows));
await q("objectives.graded", "select count(*) filter (where graded) as graded, count(*) as total from objectives");
await q("objective_edits.graded", "select column_name, is_nullable from information_schema.columns where table_name='objective_edits' and column_name='graded'");
await q("scope constraint", "select pg_get_constraintdef(oid) as d from pg_constraint where conname='blueprints_scope_known'");
await q("bp_objective_scoped", "select pg_get_constraintdef(oid) as d from pg_constraint where conname='bp_objective_scoped'");
await q("one-check index", "select indexname from pg_indexes where indexname='blueprints_one_check_per_moon'");
await q("view has graded", "select column_name from information_schema.columns where table_name='live_objectives' and column_name='graded'");
await q("view reloptions", "select reloptions from pg_class where relname='live_objectives'");
await q("student can read view", "select has_table_privilege('authenticated','live_objectives','select') as ok");
await q("inv12 mentions moon", "select position('moon' in pg_get_functiondef('inv_12_item_count_matches_blueprint'::regproc)) > 0 as ok");
await q("invariants failing", "select id, state from run_invariants() where state not in ('pass','note','ok') limit 10").catch(async () => {
  await q("invariants (raw)", "select * from run_invariants() limit 3");
});
await c.end();
