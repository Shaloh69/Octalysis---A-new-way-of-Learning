// scratch, untracked: ruling 4 (6 Oct 2026) "submit them now". Every check or
// exam left in progress on the deployment is handed in with what was recorded,
// through the API's own finishAttempt, and recorded as auto_submitted.
// Usage (via scripts/.deploy-run.tmp.mjs, which sets DATABASE_URL): add --apply to write.
import pg from "pg";
import { loadAttempt } from "./src/repo/engine-repo.js";
import { finishAttempt, recordAutoSubmit } from "./src/sitting.js";

const apply = process.argv.includes("--apply");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2 });
const { rows } = await db.query(
  `select a.id::text, p.student_id, s.title, a.started_at,
          (select count(*) from responses r where r.attempt_id = a.id)::int as answered
     from attempts a
     join assessments s on s.id = a.assessment_id
     join blueprints b on b.id = s.blueprint_id
     join profiles p on p.id = a.user_id
    where a.status = 'in_progress' and b.scope <> 'objective'`,
);
console.log(`${rows.length} open check(s) or exam(s):`);
for (const r of rows) console.log(" ", r.student_id, "·", r.title, "· started", new Date(r.started_at).toISOString(), "·", r.answered, "answered");
if (apply) {
  for (const r of rows) {
    const attempt = await loadAttempt(db, r.id);
    if (!attempt || attempt.status !== "in_progress") continue;
    const done = await finishAttempt(db, attempt);
    if (!done.alreadySubmitted) await recordAutoSubmit(db, r.id);
    console.log("  submitted", r.student_id, r.title, `${done.score}/${done.maxScore}`);
  }
} else {
  console.log("dry run: nothing written (add --apply)");
}
await db.end();
