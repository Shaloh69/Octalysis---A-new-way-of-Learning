// scratch: rewrite §1 of REVAMP-PROMPTS for the session after (9 Oct 2026).
import { readFileSync, writeFileSync } from "node:fs";

const f = "docs/redesign/REVAMP-PROMPTS.md";
const raw = readFileSync(f, "utf8");
const crlf = raw.includes("\r\n");
let s = raw.replace(/\r\n/g, "\n");
function rep(a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`expected 1, got ${n}: ${a.slice(0, 70)}`);
  s = s.replace(a, () => b);
}

rep(
  "Read docs/NEXT-SESSION.md sections 0zm, 0zl and 0zk first. PROFILES is half\ndone:",
  "Read docs/NEXT-SESSION.md sections 0zn, 0zm and 0zl first (0zn: on 9 Oct every\nmoon became graded, with a Graded switch in the Studio, the eighteenth SQL file\nis on the deployment, docs/GRADED-MOONS-PLAN.md has the rulings and what was\nbuilt). PROFILES is half\ndone:",
);
rep(
  "Run pnpm phase. Show the table, say the percentage, name the live phase. On\n8 Oct (night) it was 239/245, 98%:",
  "Run pnpm phase. Show the table, say the percentage, name the live phase. On\n9 Oct it was 239/245, 98%:",
);
rep(
  "box a person's; none of the PROFILES, chat or tour work has a box.",
  "box a person's; none of the PROFILES, chat, tour or graded-moons work has a box.",
);
rep(
  "five conditions in CLAUDE.md (the console's /changelog shows them live). On 8 Oct\nit was NOT:",
  "five conditions in CLAUDE.md (the console's /changelog shows them live). On 9 Oct\nit was NOT (and a moon's check also needs 3 live questions in its moon, so every\nmoon's Sit the check is disabled on the deployment until /items approves them):",
);
rep(
  "THEN node scripts/db-demo.mjs (SEVENTEEN SQL files: addendum-profiles.sql is the\nlast;",
  "THEN node scripts/db-demo.mjs (EIGHTEEN SQL files: addendum-graded-moons.sql is the\nlast;",
);
rep(
  "A script with an apostrophe, backtick or\nbackslash goes through the Write tool, never a heredoc;",
  "A script with an apostrophe, backtick or\nbackslash goes through the Write tool, never a heredoc (a regex's backslash was\neaten twice on 9 Oct, in a heredoc and in node -e);",
);
rep(
  "FIRST, look at the deployed student site: that\n/app/profile, the chat and the ? are live after the 8 Oct push (the Render API\nand Vercel apps were pushed to and not looked at).",
  "FIRST, look at the deployed sites: that\n/app/profile, the chat and the ? are live after the 8 Oct push, and that the 9 Oct\npush (graded moons: the moon panel's Sit the check, the Studio's Graded switch,\nthe gradebook's Moon checks) built on Render and both Vercel apps. Then fix\ndesign/specs/console-studio.spec.ts:637, whose regex /classes? tak/ cannot match\n\"1 class takes\" (the local DB has one class): it fails for that reason alone.",
);

writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("prompt ok");
