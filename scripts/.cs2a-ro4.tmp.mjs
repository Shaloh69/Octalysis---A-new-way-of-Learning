import pg from "pg";
import { readFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env","utf8").split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i), l.slice(i+1).replace(/^"|"$/g,"")];}));
const c = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await c.connect(); await c.query("begin read only");
console.log((await c.query("select * from run_invariants() where offending_count::int > 0")).rows);
await c.query("rollback"); await c.end();
