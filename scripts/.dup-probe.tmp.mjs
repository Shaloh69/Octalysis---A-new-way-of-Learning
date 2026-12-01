// Scratch: what does the real project answer to a duplicate-email admin createUser? (It must refuse; nothing is created.)
import { readFileSync } from "node:fs";
const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
  }),
);
if (!env.SUPABASE_URL.includes("ddvxkbcelpqydnjkffdr")) process.exit(1);
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
  body: JSON.stringify({ email: "dumporshemjoshua@gmail.com", password: "Probe-Only-9x!Zq-never-used", email_confirm: true }),
});
const body = await res.json().catch(() => ({}));
console.log(res.status, JSON.stringify({ error_code: body.error_code, code: body.code, msg: body.msg }));
