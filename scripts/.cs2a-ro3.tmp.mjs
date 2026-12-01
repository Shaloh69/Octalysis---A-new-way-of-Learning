import pg from "pg";
import { readFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env","utf8").split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i), l.slice(i+1).replace(/^"|"$/g,"")];}));
const c = new pg.Client({ connectionString: env.SUPABASE_DB_SESSION, ssl: { rejectUnauthorized: false } });
await c.connect(); await c.query("begin read only");
const q = async (s, p=[]) => (await c.query(s, p)).rows;
console.log("stages by book:", await q("select b.edition, count(*)::int n from stages s join subject_books b on b.id=s.book_id group by 1"));
console.log("null book:", await q("select count(*)::int n from stages where book_id is null"));
console.log("ordinal constraint gone:", await q("select count(*)::int n from pg_constraint where conname='stages_ordinal_key'"));
console.log("policies:", (await q("select tablename||'.'||policyname p from pg_policies where qual like '%my_books%' or qual like '%my_stages%' or qual like '%assessment_in_my_books%' order by 1")).map(r=>r.p).join(", "));
console.log("subject_of:", await q("select content_subject_of('03') s"));
for (const sec of ["BSCPE-2A","BSCPE-4A","BSECE-4A"]) {
  console.log(sec, await q(`select p.full_name is not null as named, (select array_agg(b.edition) from books_read_by(p.id) x join subject_books b on b.id=x) eds, (select count(*)::int from stages_read_by(p.id)) stages
     from profiles p join sections s on s.id=p.section_id where s.code=$1 and p.role='student' limit 1`, [sec]));
}
console.log("staff:", await q(`select p.role, p.full_name, (select count(*)::int from stages_read_by(p.id)) stages from profiles p where p.role in ('teacher','admin') and p.deleted_at is null order by 1,2`));
console.log("invariants:", await q("select count(*) filter (where severity='fail' and offending_count::int>0)::int fails, count(*) filter (where severity='warn' and offending_count::int>0)::int warns, count(*)::int total from run_invariants()"));
console.log("grants:", await q("select has_function_privilege('authenticated','books_read_by(uuid)','execute') a, has_function_privilege('authenticated','my_books()','execute') b"));
await c.query("rollback"); await c.end();
