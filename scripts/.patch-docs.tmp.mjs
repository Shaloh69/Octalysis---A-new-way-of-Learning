// scratch: the session's records (8 Oct 2026, night): NEXT-SESSION, PROGRESS, REVAMP-PROMPTS section 1, the plan, CLAUDE files.
import { readFileSync, writeFileSync } from "node:fs";

const lf = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const save = (f, s, like) => writeFileSync(f, readFileSync(like ?? f, "utf8").includes("\r\n") ? s.replace(/\n/g, "\r\n") : s);

/* ------------------------------------------------------------ NEXT-SESSION */
{
  const f = "docs/NEXT-SESSION.md";
  let s = lf(f);
  const anchor = "## 0zl. The Studio's moons (E2)";
  if (s.split(anchor).length !== 2) throw new Error("NEXT-SESSION anchor");
  const entry = `## 0zm. PROFILES, the first half, then two things the instructor asked for mid-session — 8 Oct 2026 (night, after 0zl)

**What the prompt asked:** PROFILES (templates, the seventeenth SQL file, the API, the
pages). **What the instructor asked, mid-session** (the session was stopped at the
console preview and redirected): **"Change how chat looks overall ... like Messenger ...
Also add a ? button on top that auto runs on only first ever log ins, it's a tutorial.
For both of these find suitable templates online and do it."** Both are built, for the
**student app**; the console was not asked about and is unchanged (see "Asked, not
assumed").

**Done and on the deployment (database) / pushed (code).**
- **The seventeenth SQL file, \`db/addendum-profiles.sql\`, on the deployment
  (ddvxkbcelpqydnjkffdr, ref checked) before the push.** \`profiles.avatar_path\`,
  \`avatar_updated_at\`, \`avatar_removed_at\`; a trigger that refuses a change to them
  unless the API's transaction sets \`app.allow_avatar_change\` (EVERY role, service_role
  included: \`profiles\` lets a student update their own row and staff write all of it, so a
  policy alone could not say "not these columns"); a CHECK that the path names its owner and
  ends \`.webp\`; \`can_see_avatar(viewer, subject)\` and \`can_remove_avatar(actor, subject)\`,
  executable by the API's connection only (a function that takes the viewer as an argument
  would let a student map who shares a section with whom); the private \`profile-images\`
  bucket (300 KB, WebP only). Checked on the deployment: columns, trigger, bucket, function
  privileges, invariants 0 failures (3 warnings), 115 live moons unchanged, **and the bucket
  refuses anonymous callers** (public URL 400, list empty, upload 403 by RLS).
- **API** (\`routes/profile.ts\`, \`avatars.ts\`): \`GET /profile\`, \`POST /profile/avatar/upload\`
  (a path the API chooses), \`PUT\`/\`DELETE /profile/avatar\` (size, type **and the stored file's
  own first bytes** are checked), \`DELETE /profiles/:userId/avatar\` (a reason, an audit row,
  the student is told). \`avatarsFor()\` gives every page a signed picture or the generated
  avatar; the chat, the roster, a student's record and the teachers rows carry it, with
  \`removable\` (the database's answer, not the page's).
- **Denial tests red first, then mutated:** 26 database denials (\`profiles-rls.spec.ts\`) and
  41 route tests (\`profile.spec.ts\`) + 4 storage-client tests. Mutation checks, each turning
  tests red: guard trigger dropped (5), path-shape check off (1), bytes check off (2). Ten
  tests passed vacuously before the addendum existed (the column was missing); the mutation
  is what proved they bite.
- **Web:** \`/app/profile\` (Starfield's character menu: the ring, captioned panels), the
  top strip's own avatar as a link, a generated planet (\`packages/tokens/avatar.css\`) as the
  fallback, \`AvatarCropper\` + \`avatar-image.ts\` (drag or arrow keys, zoom; a 512 px WebP under
  300 KB; no EXIF). **The console already holds identical copies** (pinned by
  \`apps/web/test/avatar-image.spec.ts\`) for its own page.
- **Chat, Messenger-shaped** (template Chatscope's friends demo): on a phone, screen one is a
  list of rooms (a face, a name, a line, the time) with no mission panel; screen two is one
  room filling the screen (slim header, back arrow, log, composer with Send beside the field),
  the top strip, tabs, mission panel and key hints gone. \`?room=<id>\` is a history entry, so
  the browser's Back returns. Bubbles, runs of one speaker, faces. Desktop keeps both panes.
- **The tour** (template Driver.js running): a \`?\` in the top strip, nine steps, dim page and a
  spotlight, the rest of the page \`inert\` while it runs, once per student on their first visit
  to the map, never inside a planet. **Built by hand: the repo adds no UI library.**
- Specs: \`web-profile\` (28 passed at both widths, 10 skipped by design), \`web-tour\`,
  \`web-chat\` (61 together), and the other star specs; 120 passed after the last change.
  \`pnpm verify\` exit 0 (checked with \`$?\`): API 1166 + 1 skipped, web 336, console 270, tokens 38.

**Found by LOOKING / by the gate, not by a green run:**
- The right column of the profile stretched apart (a panel spanning two rows); "SIGN OUT"
  wrapped to two lines at 380 once the avatar joined the strip; the class term was set in mono.
- **The shell's own clipping check caught the "PC ----" register cut off at 380** after the ? and
  the avatar joined the strip (my \`overflow: hidden\` did it; tighter gaps instead).
- **The ? could not be clicked at 380**: the readout's box covered it (found because the
  capture script's click timed out).
- A hidden \`tabindex=-1\` file input was a Tab stop that never took focus: it is now the visible
  label's own control, as chat's Attach is.
- Focus did not return to the ? when the tour started by itself (nothing had held it).
- **A template capture overwrote a good one with a blank page** (shadcn-admin, a 200 and a saved
  PNG): the script now keeps a capture only when headings rendered.
- The tour's shield would have blocked every other spec that visits the map: an automated
  browser (\`navigator.webdriver\`) is not given the tour unless \`octa:tour:force\` is set, and a
  test proves nothing starts without it.
- \`pnpm verify\` "exit 0" in a background-task notice was my wrapper's \`echo\`, not verify's: it had
  failed at the console typecheck (a fixture without \`avatar\`). **Read the code with \`$?\`.**
- \`TeacherRow\` gained a required \`avatar\`; a console test fixture broke the typecheck, which
  stopped \`pnpm verify\` before a single test ran. The API's new tests had not run until it was fixed.

**Not done, and said so (nothing silently dropped):**
- **The console half of PROFILES**: \`/profile\` (SPEC.md, motion.md and the page), the picture in
  the shell's avatar and menu, the roster, \`/students/:userId\` with **Remove picture** (a reason),
  the console's class chat, \`/teachers\` and \`/teachers/:key\`. The API already serves them:
  \`avatar\` (with \`removable\`) is on the roster, \`student.avatar\` and \`pictureRemovedAt\` on a
  student's record, \`avatar\` on teachers, and \`ChatPerson.avatar\` in the chat. The template is
  captured and opened (\`design/templates/console/profile/\`, SOURCE.md says what is missing).
- **No real picture has gone through the real bucket yet.** The routes are tested against a fake
  storage (and the storage CLIENT's requests against a recorder, including the Range request),
  the browser's half against a stand-in, and the bucket's anonymous refusals against the live
  project. The first real signed upload, the bytes check on a real file and a real removal need
  two throwaway accounts on the deployment (as the chat's did, 6 Oct): **ask first**, then clean up.
- **\`design/specs/r3-inventory.spec.ts\` was not run** (it needs the console preview and I did not
  start it), and no console spec was run: the console's changes are an unused pair of files and
  one CSS import (\`pnpm verify\` and \`pnpm build\` pass).
- The deployed Render API and both Vercel apps were pushed to but **not looked at** after the
  deploy: check that \`/app/profile\`, the chat and the ? are live on https://octa-web-dusky.vercel.app.
- The tour's auto-start is remembered **per browser** (localStorage, keyed by account), not in the
  database: a student on a second device sees it again. A server flag is one column and one route if
  the instructor wants it.
- A last-message preview on a chat row (the API gives the time, not the text); an instructor's own
  picture as the private thread's face.
- \`docs/IMPLEMENTED.md\` is stale (it lists 13 student routes and no chat, changelog or profile).

**Asked, not assumed (the instructor's to answer):** does the **console** get the ? tour and the
Messenger-shaped chat too (the console's chat is a staff desktop page and was left alone)? Should
"once" be per account in the database rather than per browser?

**State of the deployment, 8 Oct (night):** unchanged content-wise. Stage 01: 14 live, 1 at review,
2 retired; 02: 24, 03: 33, 04: 24 all at review, none live. **The Prelim is NOT runnable on
students** (14 of the act-1 bank's 96 are live). Deployment invariants 0 failures, 3 warnings.

**Measured:** phase **239/245 (98%)**, unchanged: none of today's work has a box in R0-R5.

**Next:** the console half of PROFILES (\`docs/redesign/REVAMP-PROMPTS.md\` §1), then T2.

---

`;
  s = s.replace(anchor, entry + anchor);
  save(f, s, f);
}

/* ---------------------------------------------------------------- PROGRESS */
{
  const f = "docs/PROGRESS.md";
  let s = lf(f);
  const anchor = "**8 Oct 2026 (night):** phase report **239/245 (98%)**";
  if (!s.includes(anchor)) throw new Error("PROGRESS anchor");
  const line = `**8 Oct 2026 (later, night):** phase report **239/245 (98%)**, unchanged (none of the day's work has
a box in R0-R5). **PROFILES, first half:** the seventeenth SQL file (\`addendum-profiles.sql\`) is on
Supabase, the picture API and the student's \`/app/profile\` are built and pushed; the console's
\`/profile\`, its roster, a student's record, the chat and the teachers pages are NOT (the API already
serves them). **Also built, on the instructor's request mid-session:** the student chat as Messenger's
two screens on a phone, and a \`?\` first-run tour. No real picture has gone through the real bucket yet.
Prelim NOT runnable (14 of 96 live). Detail: \`NEXT-SESSION.md\` §0zm.

`;
  s = s.replace(anchor, line + anchor);
  save(f, s, f);
}

/* --------------------------------------------------------- REVAMP-PROMPTS */
{
  const f = "docs/redesign/REVAMP-PROMPTS.md";
  let s = lf(f);
  const a = s.indexOf("## 1. Start here — the next session: PROFILES");
  const b = s.indexOf("## 1b. Parked");
  if (a < 0 || b < 0) throw new Error("REVAMP-PROMPTS anchors");
  const fresh = `## 1. Start here — the next session: PROFILES, the console half

\`\`\`
Read docs/NEXT-SESSION.md sections 0zm, 0zl and 0zk first. PROFILES is half
done: the seventeenth SQL file (db/addendum-profiles.sql) is on the deployment,
the picture API is built and pushed, and the STUDENT's /app/profile, the top
strip's avatar, the Messenger-shaped student chat and the ? tour are built.
What is left is the console half, then T2. The order is T1 (done) -> CS1 (done)
-> E1, E2, E1.5 (done) -> PROFILES (this session finishes it) -> T2 -> CS2 ->
the student bot and Study Session -> the app with CS3. Then docs/PROFILES-PLAN.md
in full, design/templates/web/profile/SPEC.md (the student's page: the console's
follows its picture controls) and design/templates/console/profile/SOURCE.md (the
captured shadcn-admin reference and why two captures were rejected), db/CLAUDE.md
(V-29, V-30), apps/console/CLAUDE.md's /teachers, /teachers/:key and /students/:id
rows. Then root CLAUDE.md: hard rules 3, 8 and 10, "Templates are ARTIFACTS",
"THE HARDEST RULE", "NEVER PROCEED TO ANOTHER PAGE", "REDO THE PAGE". Do not
re-derive what those carry.

Run pnpm phase. Show the table, say the percentage, name the live phase. On
8 Oct (night) it was 239/245, 98%: R3 87/88, R4 46/48, R5 21/24, every open
box a person's; none of the PROFILES, chat or tour work has a box. Then say
plainly whether Prelim-worth of data is okay to run on students, checking the
five conditions in CLAUDE.md (the console's /changelog shows them live). On 8 Oct
it was NOT: on the deployment stage 01 has 14 live, 1 at review, 2 retired, and
02 (24), 03 (33) and 04 (24) are all at review, none live (14 of the act-1
bank's 96); deployment invariants 0 failures (3 warnings).

Confirm everything is green before touching anything, AGAINST BUILDS. After a
reboot, start Docker Desktop first. Kill orphaned API trees and previews:
stopping a background task does NOT stop its server, so kill by PID (netstat
-ano, taskkill //T //F //PID) and prove the port is free. Run pnpm db:reset,
THEN node scripts/db-demo.mjs (SEVENTEEN SQL files: addendum-profiles.sql is the
last; the demo section now has a CPE 412 class). Start ONE pnpm dev:api and
prove it with a real GET (readyz); curl again after EVERY db:reset. Build each
app in the FOREGROUND (pnpm build), then start its preview with the Bash tool's
run_in_background (npx vite preview --port 5185 for web, 5186 for console) and
kill it by PID before the next build: a preview started inside a script, or
with &, held the tool's pipe open and hung it three times on 8 Oct. Export
OCTA_WEB_URL and OCTA_CONSOLE_URL. Every API test run, and pnpm verify, empties
the seeded database: reset and reseed before any Playwright run. READ pnpm
verify's exit code with $? (a background-task "exit 0" was a wrapper's echo on
8 Oct, and verify had failed). A script with an apostrophe, backtick or
backslash goes through the Write tool, never a heredoc; a multi-line edit of a
file with CRLF endings (StarShell.tsx, App.tsx, main.tsx) needs a patch that
matches on LF and writes back CRLF. Git Bash rewrites a leading-slash argument
into a Windows path: MSYS_NO_PATHCONV=1. The keyboard-reach helper tabs from the
top of the page with a budget, so give it scope "main". A capture script must
keep a capture only when its headings rendered (a blank 200 overwrote a good
template on 8 Oct). design/specs/_profile-fixture.ts stands in for Storage
(the local API has none); scripts/.profile-look.tmp.mjs, .chat-look.tmp.mjs and
.tour-look.tmp.mjs are the capture scripts (gitignored scratch).

The deployment: API https://octa-api-noq2.onrender.com, student site
https://octa-web-dusky.vercel.app, console https://octa-console.vercel.app,
Supabase ddvxkbcelpqydnjkffdr (the root .env's SUPABASE_DB_SESSION; never
print it; SUPABASE_DB_DIRECT and _POOLED name ANOTHER project).
scripts/.deploy-q.tmp.mjs runs SQL there after checking the ref; pnpm
db:push:check prints the host. FIRST, look at the deployed student site: that
/app/profile, the chat and the ? are live after the 8 Oct push (the Render API
and Vercel apps were pushed to and not looked at).

The work:

0. THE REAL BUCKET, with the instructor's approval (ask, as the chat's was):
   two throwaway accounts in a TEST section; a real signed upload of a
   browser-made WebP, the bytes check on a real file, a classmate's signed
   download, a teacher's removal (audited, the student told), a student
   outside the section refused; then remove the accounts and files. Nothing
   has gone through the real bucket yet; routes ran against a fake.
1. The console's /profile (teacher and admin): SPEC.md (every control, the four
   tests) and motion.md first, from design/templates/console/profile/template.png;
   then the page. Employee ID (teacher_directory) and the classes they hold. The
   picture editor is the web's: apps/console already holds AvatarCropper.tsx and
   avatar-image.ts, pinned identical to the web's. Link it from the shell's
   account menu; the shell's shell-avatar shows the picture.
2. The picture where the console names a person, each through its page gate:
   the roster (/students), /students/:userId with Remove picture (a dialog, a
   reason, the server audits, the student is told; show it only when
   avatar.removable), the class chat (/chat: author avatars; Remove from a
   message), /teachers and /teachers/:key. The API already returns avatar
   (with removable) on all of them.
3. Each page's gate: spec at 1440 and 380, the six assertions, screenshots
   OPENED. Also run what this session could not: design/specs/r3-inventory.spec.ts
   and the console specs against builds.
4. ASK, do not assume: should the console get the ? tour and the Messenger-shaped
   chat too (the student app has both; the console's chat is a staff desktop page
   and was left alone)? Should the tour's "once" live in the database rather than
   the browser?

Not this session (do not start): T2, CS2, the student bot, CS3. T2 will narrow
can_remove_avatar() in db/addendum-profiles.sql to a teacher's own classes and add
the matching denial test (it is any teacher until then, the plan's ruling).

Still owed by the instructor (do not build around them): the first teacher
roster import on /teachers and a first real claim at /claim; whether
/teachers leaves Records for a nav group of its own; which of
STUDY-AND-BOT-PLAN.md section 4's features to build; the four engine keys;
approving the 81 act-1 items at review (the Prelim needs 96 live), the 131
questions for 09-12, the chapter drafts 08-13, 17 figures and the 8 summaries
still to review (on the Studio's To review); the screen-reader pass.

Hard rule 10 binds. Never stage apps/console/.env.example (the instructor put
a key in it). Any visual change goes through its page gate. Before the last
commit run pnpm changelog and add the day's entry to
content/changelog/highlights.json (and the roadmap), so the changelogs say what
shipped.

End: pnpm phase with the percentage, the Prelim sentence checked,
docs/NEXT-SESSION.md and PROGRESS.md updated, REVAMP-PROMPTS.md section 1
rewritten for the session after, committed and pushed, and the next prompt
given in one plain fenced block.
\`\`\`

`;
  s = s.slice(0, a) + fresh + s.slice(b);
  save(f, s, f);
}

/* ------------------------------------------------------------ the plan */
{
  const f = "docs/PROFILES-PLAN.md";
  let s = lf(f);
  s = s.replace("# Profile pages and profile pictures — plan v1, APPROVED 7 Oct 2026 (night), nothing built",
    "# Profile pages and profile pictures — plan v1, APPROVED 7 Oct 2026 (night); the database, the API and the STUDENT's page built 8 Oct 2026, the console's half still to build");
  s += `
## 5. Built, 8 Oct 2026 (night)

Done: \`db/addendum-profiles.sql\` (on the deployment), the picture API
(\`routes/profile.ts\`, \`avatars.ts\`), the student's \`/app/profile\`, the top strip's
avatar, the generated planet as the fallback, the picture in the student chat.
Read \`NEXT-SESSION.md\` §0zm for what was found and what is unverified (no real
picture has been through the real bucket). **Not done:** \`/profile\` (console), the
roster, \`/students/:userId\` (with Remove), the console chat, \`/teachers\` and
\`/teachers/:key\`; the API already serves them (\`avatar\`, with \`removable\`).

Departures from the plan above: a staff member's picture is seen by every
signed-in student (they are in the chat with them), not only "their class"; "a
teacher of that student" is any teacher until T2, as §1 said, and lives in one
function (\`can_remove_avatar\`) for T2 to narrow; the self-removal path is not a
moderation and is not audited, a teacher's or the admin's is.
`;
  save(f, s, f);
}

/* ------------------------------------------------------------ CLAUDE files */
{
  let f = "db/CLAUDE.md";
  let s = lf(f);
  const a = "- Drop an item row. Retire it.";
  if (!s.includes(a)) throw new Error("db/CLAUDE anchor");
  s = s.replace(a, `- Add a client write path to \`profiles.avatar_path\`, \`avatar_updated_at\` or \`avatar_removed_at\`
  (PROFILES, 8 Oct 2026). \`profiles\` lets a student update their own row and staff write all of
  it, so a policy could not exclude three columns: \`profiles_avatar_guard\` refuses a change unless
  the API's transaction sets \`app.allow_avatar_change\`, for every role including service_role.
  \`can_see_avatar()\` and \`can_remove_avatar()\` are executable by the API's connection only (they
  take the viewer as an argument). \`profile-images\` is a private bucket with no client policy;
  \`profiles-rls.spec.ts\` fails if any of this changes.
${a}`);
  save(f, s, f);

  f = "CLAUDE.md";
  s = lf(f);
  const old = "`addendum-studio-moons.sql` (local\n  prepends `local-bootstrap.sql`).";
  if (!s.includes("`addendum-studio-moons.sql` (local")) throw new Error("CLAUDE.md apply-order anchor");
  s = s.replace("`addendum-studio-moons.sql` (local", "`addendum-studio-moons.sql` → `addendum-profiles.sql` (local");
  s = s.replace("drop, recreate, apply all SIXTEEN SQL files, run invariants", "drop, recreate, apply all SEVENTEEN SQL files, run invariants");
  s = s.replace("and the SQL apply order is **sixteen files**", "and the SQL apply order is **seventeen files**");
  save(f, s, f);

  f = "apps/web/CLAUDE.md";
  s = lf(f);
  const w = "`/app/settings`, `/app/changelog` (What's new";
  if (!s.includes(w)) throw new Error("web CLAUDE anchor");
  s = s.replace(w, "`/app/settings`, `/app/profile` (8 Oct 2026: a picture, name, number, classes), `/app/changelog` (What's new");
  s += `
## Added 8 Oct 2026 (night)
- **Profile pictures** (\`docs/PROFILES-PLAN.md\`): \`/app/profile\`; the top strip's avatar links to it; a
  picture is cropped and re-encoded to a 512 px WebP under 300 KB in the browser (\`lib/avatar-image.ts\`,
  \`components/AvatarCropper.tsx\`, **identical to apps/console's, pinned by a test**); the generated planet
  (\`packages/tokens/avatar.css\`) is the fallback; never drawn on \`[data-paper]\`.
- **Chat is Messenger's two screens on a phone** (899 and under): the rooms, then one room filling the
  screen (\`.star-shell.is-chat-thread\` hides the strip, tabs, mission panel and key hints).
- **The first-run tour** (\`shell/Tour.tsx\`, a ? in the top strip): once per student on their first visit to
  the map (\`localStorage octa:tour:v1:<user id>\`), \`inert\` page behind it, StarShell only, never in a planet.
  An automated browser is not given it unless \`octa:tour:force\` is set.
`;
  save(f, s, f);
}
console.log("docs ok");
