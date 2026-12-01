// Scratch: run a script with DATABASE_URL = the root .env's SUPABASE_DB_SESSION, never printed.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const env = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
const url = env.SUPABASE_DB_SESSION;
if (!url || !url.includes("ddvxkbcelpqydnjkffdr")) { console.log("refusing: SUPABASE_DB_SESSION does not name ddvxkbcelpqydnjkffdr"); process.exit(1); }
console.log("target: ddvxkbcelpqydnjkffdr");
const r = spawnSync(process.execPath, process.argv.slice(2), { env: { ...process.env, DATABASE_URL: url }, encoding: "utf8" });
const scrub = (s) => (s ?? "").split(url).join("<deployment>");
process.stdout.write(scrub(r.stdout)); process.stderr.write(scrub(r.stderr));
process.exit(r.status ?? 1);
