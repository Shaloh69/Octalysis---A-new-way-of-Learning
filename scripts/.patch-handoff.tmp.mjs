import { readFileSync, writeFileSync } from "node:fs";

const SCRATCH = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/cafe3433-f4cf-4ef2-a5e9-bece45526cdf/scratchpad";

function load(f) {
  let s = readFileSync(f, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  return { s, crlf };
}
const save = (f, s, crlf) => writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);

const totals = process.argv[2] ?? "TOTALS_PLACEHOLDER";

/* ---- REVAMP-PROMPTS §1: the next session is T2 ---- */
{
  const f = "docs/redesign/REVAMP-PROMPTS.md";
  let { s, crlf } = load(f);
  const prompt = readFileSync(`${SCRATCH}/t2-prompt.txt`, "utf8").replace(/\r\n/g, "\n").trimEnd();
  const a = s.indexOf("## 1. Start here");
  const b = s.indexOf("## 1b. Parked");
  if (a < 0 || b < 0) throw new Error("markers");
  s =
    s.slice(0, a) +
    "## 1. Start here — the next session: T2 (teachers see only their own classes)\n\n```\n" +
    prompt +
    "\n```\n\n" +
    s.slice(b);
  s = s.replace(
    /## 1b\. Parked — the session after: T2 \(teachers see their own classes\)\n\nNo prompt is written yet: it is written by the PROFILES session, from\n`docs\/TEACHERS-AND-SUBJECTS-PLAN.md`\. The order after it is CS2, the student\nbot and Study Session, then the app with CS3 \(`docs\/COURSE-STUDIO-PLAN.md` §4\)\./,
    "## 1b. Parked — the session after: CS2 (a subject as its own star system)\n\nNo prompt is written yet: it is written by the T2 session, from\n`docs/COURSE-STUDIO-PLAN.md` §5. The order after it is the student bot and Study\nSession, then the app with CS3 (`docs/COURSE-STUDIO-PLAN.md` §4).",
  );
  save(f, s, crlf);
}

/* ---- PROGRESS.md: STATE NOW ---- */
{
  const f = "docs/PROGRESS.md";
  let { s, crlf } = load(f);
  const marker = "## STATE NOW\n\n";
  const at = s.indexOf(marker);
  if (at < 0) throw new Error("STATE NOW");
  const entry = `**9 Oct 2026 (night):** phase report **239/245 (98%)**, unchanged (no box in R0-R5 covers it).
**PROFILES is finished:** the console's \`/profile\` and the picture on the shell, the roster, a student's
record (Remove picture), the chat and the Teachers pages are built, gated and pushed; **a real picture went
through the real bucket** (27 of 27 checks on the deployment). **The nineteenth SQL file**
(\`addendum-tour.sql\`, \`profiles.tour_seen_at\`) is on Supabase: the first-run tour is remembered per account,
in the database. The console got the ? tour and the Messenger-shaped chat (the instructor answered "Both").
\`pnpm verify\` exit 0. Prelim NOT runnable (39 of the act-1 bank's 96 live: 01 and 02; 03 and 04 are at
review). Left on the deployment: two banned throwaway accounts and two TEST sections (append-only guards).
Detail: \`NEXT-SESSION.md\` §0zo. Next: T2.

`;
  s = s.slice(0, at + marker.length) + entry + s.slice(at + marker.length);
  s = s.replace(/\*\*Last updated:\*\* [^\n]+/, "**Last updated:** 9 October 2026 (night).");
  save(f, s, crlf);
}

/* ---- NEXT-SESSION.md: §0zo above §0zn ---- */
{
  const f = "docs/NEXT-SESSION.md";
  let { s, crlf } = load(f);
  const sec = readFileSync(`${SCRATCH}/s0zo.md`, "utf8").replace(/\r\n/g, "\n").replace("TOTALS_PLACEHOLDER", totals);
  const at = s.indexOf("## 0zn. Every moon is graded");
  if (at < 0) throw new Error("0zn");
  if (s.includes("## 0zo.")) throw new Error("0zo already there");
  s = s.slice(0, at) + sec + s.slice(at);
  save(f, s, crlf);
}
console.log("ok");
