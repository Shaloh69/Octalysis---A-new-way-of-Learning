import pg from "pg";
import { readFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env","utf8").split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i), l.slice(i+1).replace(/^"|"$/g,"")];}));
const c = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await c.connect(); await c.query("begin read only");
console.log((await c.query(`select s.code, count(p.id) filter (where p.role='student') students,
  count(sp.user_id) progress_rows, max(sp.last_seen_at) last_seen
  from sections s left join profiles p on p.section_id=s.id left join stage_progress sp on sp.user_id=p.id group by s.code order by s.code`)).rows);
console.log((await c.query(`select l.at, l.action, l.payload from audit_log l where l.action like 'class.%' or l.action like 'admin.class%' order by l.at`)).rows.map(r=>JSON.stringify(r)).join("\n"));
await c.query("rollback"); await c.end();
