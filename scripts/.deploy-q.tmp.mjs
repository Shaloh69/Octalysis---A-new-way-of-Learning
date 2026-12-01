// scratch: reads the root .env's SUPABASE_DB_SESSION, prints only the ref check and query rows
import { readFileSync } from "node:fs";
import pg from "pg";
const env = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
const url = env.SUPABASE_DB_SESSION;
if (!url) { console.log("SUPABASE_DB_SESSION absent"); process.exit(1); }
const ok = url.includes("ddvxkbcelpqydnjkffdr");
console.log("names ddvxkbcelpqydnjkffdr:", ok);
if (!ok) process.exit(1);
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
for (const q of process.argv.slice(2)) { const r = await c.query(q); console.log(JSON.stringify(r.rows)); }
await c.end();
