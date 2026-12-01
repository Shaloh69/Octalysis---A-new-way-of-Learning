// scratch: the docs for the graded-moons session (9 Oct 2026). Not committed.
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${f}: expected 1, got ${n}: ${a.slice(0, 80)}`);
    s = s.replace(a, () => b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

/* ---- the plan: what was built */
{
  const f = "docs/GRADED-MOONS-PLAN.md";
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n").trimEnd();
  s += `

## Built — 9 Oct 2026

All of the order above, in three commits (\`220e04e\` db + api, \`4e141db\` console, \`1c72f8b\` web).

- **Database:** \`db/addendum-graded-moons.sql\` (the eighteenth file). \`objectives.graded\`
  (default true; **all 115 live moons are graded on the deployment**), \`objective_edits.graded\`
  (null = unchanged), scope \`moon\` with exactly one check per moon, \`live_objectives\` carries
  \`graded\`, INV-12 exempts moon papers. Applied to Supabase (ref ddvxkbcelpqydnjkffdr,
  checked) before the push; invariants 0 failures.
- **API:** \`POST /objectives/:id/check\` (404 unknown/unpublished, 403 locked, 409 not graded or
  no live questions; creates no attempt, so nothing of the paper exists before Start). A moon
  check is sat like a stage check (five attempts, the best counts); the journey stays
  unlimited and ungraded. The gradebook: Quizzes is the mean over the stage checks sat AND the
  graded moon checks sat; a switched-off moon drops out and its sittings are kept; the CSV gains
  \`moon_<id>\` columns. The Studio's Publish applies \`graded\`, says so in its moves and audits a
  \`grading\` list (id, new state, students who had sat it).
- **Student app:** the moon panel's Grading row, **Sit the check** (Enter) with **Practise first**
  beside it; a moon not graded keeps **Enter journey**. A graded moon's journey says it is not the
  graded check and links to it. The check's start prompt says "moon", not "stage".
- **Console:** a Graded switch on each moon row (a word and a position, \`aria-disabled\` while it
  saves so keyboard focus survives); flipping back drops the staged change; the Publish dialog
  states the gradebook effect before it happens; the add form asks "Graded" (on by default). The
  gradebook's third view, **Moon checks**.
- **Also in this commit range:** \`RouteBoundary\` (web) and \`PageBoundary\` (console) so one render
  fault shows a retry instead of an empty page, after \`/students/:id\` went blank when an attempt
  was opened (an answer shaped \`{index}\` was rendered as an object).

**Measured:** \`pnpm verify\` exit 0 (API 1220 passed, web 336, console 272). Playwright:
\`web-moon-check\` 23, \`console-studio-moons\` 49 + 1 skip, \`console-gradebook\` 15 moon tests
beside the existing 52. **Not green, not mine:** \`console-studio.spec.ts:637\` asserts
\`/classes? tak/\`, which cannot match "1 class takes" (the regex needs "classe"); the local DB has
one class. Fix the regex to \`/class(es)? take?s?/\` or seed two classes.

**Not verified / open:** a graded moon sat end to end on the deployment by a real student; the
deployed Vercel/Render builds after this push; the 380 gradebook list with 18+ moons is a list by
rule, tested with 30.
`;
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

/* ---- NEXT-SESSION */
patch("docs/NEXT-SESSION.md", [
  [
    "## 0zm. PROFILES, the first half,",
    `## 0zn. Every moon is graded, a Graded switch, and a blank-page fix — 9 Oct 2026 (after 0zm)

**What the instructor asked, mid-session:** "are moons recorded also?" then **"No I want
everything to be graded. Moons are still as important as checks. Add a control for each moon
to be able [to say] if graded or not"**; then "also when clicking dropdowns this happens to the
page" (the console's student record went blank) and "when entering moons, instead of auto checks
it defaults to [practice]". Four rulings, all the recommended option: a moon check is sat like a
stage check (a paper, five tries, the best counts); it counts into Quizzes as one more quiz at a
stage check's weight (the five syllabus weights stay fixed); all 115 live moons start graded; a
teacher flips each in the Studio through Draft then Publish, with a reason, audited.

**Built, pushed (code) and on the deployment (database).** Detail and the rulings:
\`docs/GRADED-MOONS-PLAN.md\` ("Built"). The eighteenth SQL file, \`addendum-graded-moons.sql\`,
was applied with \`pnpm db:push --file\` after \`db:push:check\` named ddvxkbcelpqydnjkffdr, and
checked there: 115 of 115 live moons graded, constraints, the view (\`security_invoker\`), INV-12,
invariants clean. **The blank page:** the record rendered an answer shaped \`{index}\` as an object;
fixed at the source (\`answerText\`), the console's normaliser, and a \`PageBoundary\` / \`RouteBoundary\`
so a fault shows a retry; regression spec \`console-record-answers.spec.ts\`.

**Found while testing, fixed:** the Graded switch used \`disabled\` while it saved, which dropped
keyboard focus and never gave it back; it is \`aria-disabled\` now (a spec holds it). The CSV test
hard-coded 18 stage columns and failed once moon columns existed; it counts them now.

**Open, in order.**
1. **Console \`/profile\`** and the picture in the console shell, roster, \`/students/:userId\`
   (Remove), console chat and \`/teachers*\` (PROFILES second half, unchanged from 0zm).
2. A real picture through the real bucket with throwaway accounts (ask first).
3. \`console-studio.spec.ts:637\`'s regex (see the plan's "Built").
4. Check the deployed Render and both Vercel builds after this push; \`docs/IMPLEMENTED.md\` is stale.
5. **Prelim is not runnable:** 14 of 96 act-1 questions are live. A moon check also needs 3 live
   questions in its moon, so on the deployment every moon's "Sit the check" is disabled until
   its questions are approved at /items; the moon panel says so ("This moon has no questions yet").

---

## 0zm. PROFILES, the first half,`,
  ],
]);

/* ---- PROGRESS */
patch("docs/PROGRESS.md", [
  [
    "## STATE NOW\n",
    `## STATE NOW

**9 Oct 2026:** phase report **239/245 (98%)**, unchanged (no box in R0-R5 covers it). **Every moon
is graded, with a switch:** the eighteenth SQL file (\`addendum-graded-moons.sql\`) is on Supabase
(all 115 live moons graded), a moon's check is a paper like a stage check and counts as one more
quiz, the Studio has a Graded switch per moon, the gradebook has a Moon checks view, the student's
moon panel leads with Sit the check. Also fixed: the blank console record (an answer rendered as an
object) plus a boundary in each app. \`pnpm verify\` green. Prelim NOT runnable (14 of 96 act-1
questions live; moon checks also wait on live questions). Detail: \`NEXT-SESSION.md\` §0zn.
`,
  ],
]);

/* ---- root CLAUDE.md */
patch("CLAUDE.md", [
  [
    "`addendum-profiles.sql` (local\n  prepends `local-bootstrap.sql`).",
    "`addendum-profiles.sql` → `addendum-graded-moons.sql` (local\n  prepends `local-bootstrap.sql`).",
  ],
  ["apply all SEVENTEEN SQL files", "apply all EIGHTEEN SQL files"],
  ["the SQL apply order is **seventeen files**", "the SQL apply order is **eighteen files**"],
  [
    "     A moon's journey is practice and is exempt from all of this.",
    "     A moon's journey is practice and is exempt from all of this. **A moon's CHECK is not**\n     (8 Oct 2026: every moon is graded unless a teacher switches it off; `docs/GRADED-MOONS-PLAN.md`):\n     it is a paper under every line above, like a stage check.",
  ],
]);

/* ---- db/CLAUDE.md */
{
  const f = "db/CLAUDE.md";
  const s = readFileSync(f, "utf8");
  const i = s.indexOf("## Never");
  if (i < 0) throw new Error("db/CLAUDE.md: no Never");
  const raw = s;
  const crlf = raw.includes("\r\n");
  const t = raw.replace(/\r\n/g, "\n");
  const j = t.indexOf("## Never");
  const out =
    t.slice(0, j) +
    `## Graded moons (the eighteenth file, 9 Oct 2026)

\`addendum-graded-moons.sql\`: \`objectives.graded\` (default true) and \`objective_edits.graded\` (null =
unchanged), blueprint scope \`moon\` (one per moon: \`blueprints_one_check_per_moon\`), \`live_objectives\`
carries \`graded\`, INV-12 exempts \`objective\` and \`moon\` papers. **Never write \`objectives.graded\`
outside the Studio's publish** (\`services/api/src/moons.ts\`): it is a teacher's published decision
with a reason and an audit row, and it changes the gradebook.

` +
    t.slice(j);
  writeFileSync(f, crlf ? out.replace(/\n/g, "\r\n") : out);
}

console.log("docs patched");
