import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  let s = readFileSync(f, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(f + " missing: " + a.slice(0, 70));
    s = s.replace(a, b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

/* ---- the changelogs ---- */
{
  const f = "content/changelog/highlights.json";
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = j.updates.find((u) => u.date === "2026-10-09");
  day.title = "Every moon is graded; teachers get a profile, a tour and a Messenger-style chat";
  day.studentTitle = "Moons have a graded check; the tour remembers you";
  day.teachers.push(
    "Your own profile page, from the account menu: your picture, your name and role, your Employee ID and the classes you hold. Students, the other teachers and the admin see your picture; the admin can remove it. The picture also shows in the sidebar, on the roster, on a student's record, in the chat and on the Teachers pages. A teacher can remove a student's picture (Actions on the record, or Remove picture on a chat message) with a reason; the removal is audited and the student is told on their own profile.",
    "A ? in the sidebar (and the top bar on a phone) starts a one-minute tour of the console: where In class, Students, Course and Records are, your account, and the ? itself. It starts once, on your first visit, and is remembered on your account, so a second device does not show it again.",
    "The chat looks like Messenger: bubbles in runs of one speaker with faces, Attach, the field and Send in one row. On a phone it is two screens (the rooms, then one room with a back arrow); opening the rooms marks nothing read.",
    "Checked on the real storage with throwaway accounts: a picture uploads, a classmate sees it on a signed link, a student from another section and a classmate cannot remove it, a file that only claims to be a picture is refused, and a teacher's removal deletes the file and is in the audit log.",
  );
  day.students.push(
    "The first-run tour is now remembered on your account instead of your browser, so it will not start again on a second device or after clearing your browser data. The ? in the top strip still brings it back.",
  );
  writeFileSync(f, JSON.stringify(j, null, 2) + "\n");

  const g = "content/changelog/roadmap.json";
  const r = JSON.parse(readFileSync(g, "utf8"));
  const p = r.next.find((n) => n.id === "Profiles");
  p.what =
    "A profile page with an uploaded picture for students, teachers and the admin. Built: the database, the server, the student's page, the teacher's and admin's /profile, and the picture on the roster, a student's record, the chat and the Teachers pages, with a teacher's or the admin's removal (a reason, audited). Checked on the real storage. T2 will narrow who a teacher may remove a picture of to their own classes.";
  p.state = "built 9 Oct";
  writeFileSync(g, JSON.stringify(r, null, 2) + "\n");
}

/* ---- the SQL list ---- */
patch("CLAUDE.md", [
  ["`addendum-profiles.sql` → `addendum-graded-moons.sql` (local", "`addendum-profiles.sql` → `addendum-graded-moons.sql` → `addendum-tour.sql` (local"],
  ["apply all EIGHTEEN SQL files, run invariants", "apply all NINETEEN SQL files, run invariants"],
  ["the SQL apply order is **eighteen files**", "the SQL apply order is **nineteen files**"],
]);

patch("db/CLAUDE.md", [
  [
    "## Graded moons (the eighteenth file, 9 Oct 2026)",
    `## The first-run tour (the nineteenth file, 9 Oct 2026)

\`addendum-tour.sql\`: one column, \`profiles.tour_seen_at\` (null = the account has not had the tour),
set once by \`POST /api/v1/profile/tour\` and never moved (instructor, 9 Oct: "in the database", not the
browser). It is a convenience and never a grade, so unlike the picture's columns it has no write guard;
what is tested (\`services/api/test/tour.spec.ts\`, red first, and a mutation check that the set-once rule
bites) is that nobody can write ANOTHER person's flag (\`p_update\`'s \`id = auth.uid()\` leaves it at zero
rows) and that anon reads nothing. Applied to the deployment (ddvxkbcelpqydnjkffdr) before the code.

## Graded moons (the eighteenth file, 9 Oct 2026)`,
  ],
]);

patch("docs/PROFILES-PLAN.md", [
  [
    "# Profile pages and profile pictures — plan v1, APPROVED 7 Oct 2026 (night); the database, the API and the STUDENT's page built 8 Oct 2026, the console's half still to build",
    "# Profile pages and profile pictures — plan v1, APPROVED 7 Oct 2026 (night); BUILT: the database, the API and the student's page 8 Oct 2026, the console's half 9 Oct 2026",
  ],
  [
    "## 5. Built, 8 Oct 2026 (night)",
    `## 5b. Built, 9 Oct 2026: the console's half

\`/profile\` for teachers and the admin (\`design/templates/console/profile/\`: SOURCE, SPEC, motion; spec
\`console-profile.spec.ts\`, 46 tests at 1440 and 380, the six assertions on all three themes), linked from the
account menu; the picture in the shell's account block, the roster (table and list), \`/students/:userId\`
(**Remove picture…** in Actions, only where the server says \`removable\`, a reason, audited, the student is
told), the class chat (faces; **Remove picture** on a message) and \`/teachers\`, \`/teachers/:key\`. **Checked
on the real bucket** with throwaway accounts (27 checks): a browser-made WebP uploads on a signed URL; the
stored bytes are read back identical; a file that claims to be WebP but is not is refused and deleted; a path in
another person's folder is refused; the bucket refuses over 300 KB; a classmate's signed download returns the
bytes; a student of another section and a classmate cannot remove it; the object has no public URL and a
signed-in student cannot read it straight from storage; a teacher's removal deletes the file, tells the student
(\`removedAt\`) and writes \`audit_log\`. **Left on the deployment, and why:** \`audit_log\` and \`chat_messages\` are
append-only in the database and reference \`auth.users\`, so the throwaway teacher (one audit row) and the
student who posted one chat message could not be deleted: both are banned, the teacher's profile is
soft-deleted, the message is tombstoned, and the two TEST sections (\`TEST-PROFILES-A\`, \`-B\`, with one chat room,
no classes) remain. Nothing else is left.

## 5. Built, 8 Oct 2026 (night)`,
  ],
]);
console.log("ok");
