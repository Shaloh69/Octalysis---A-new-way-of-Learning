import { readFileSync, writeFileSync } from "node:fs";

const f = "docs/IMPLEMENTED.md";
let s = readFileSync(f, "utf8");
const crlf = s.includes("\r\n");
if (crlf) s = s.replace(/\r\n/g, "\n");

const a = s.indexOf("## Routes\n");
const b = s.indexOf("---\n\n## Services");
if (a < 0 || b < 0) throw new Error("markers");
s =
  s.slice(0, a) +
  `## Routes

**Re-measured 9 Oct 2026 (routes and route modules only; the rest of this file is still the 8 September
audit, and says so).** Read from the two \`App.tsx\` files and \`services/api/src/routes\`.

**\`apps/web\` — 21 paths**
\`/\` (redirects to \`/app\`) · \`/login\` · \`/register\` · \`/forgot-password\` · \`/reset-password\` ·
\`/maintenance\` · \`/app\` (the 3D map, the only map; \`/app/map\` redirects to it) · \`/app/stages\` ·
\`/app/progress\` · \`/app/work\` · \`/app/chat\` · \`/app/settings\` · \`/app/profile\` · \`/app/changelog\` ·
\`/app/stage/:id\` · \`/app/stage/:id/check\` · \`/app/stage/:id/moon/:objectiveId\` ·
\`/app/stage/:id/moon/:objectiveId/check\` · \`*\` (404).
Not built: the public marketing site (\`/about\`, \`/course\` …), \`/app/notebook\`, \`/app/mistakes\`,
\`/app/final\`, \`/app/help\`, \`/app/live\`, \`/app/lab\`.

**\`apps/console\` — 29 paths**
\`/signin\` · \`/forgot-password\` · \`/reset-password\` · \`/claim\` · \`/live/present\` · \`/\` (to \`/locks\`) ·
\`/locks\` · \`/live\` · \`/chat\` · \`/students\` · \`/students/:userId\` · \`/attempts/:attemptId\` · \`/gradebook\` ·
\`/assessments\` · \`/items\` · \`/submissions\` · \`/studio\` (+ \`review\`, \`:subject\`, \`:subject/:stageId\`) ·
\`/content\` and \`/content/:stageId\` (redirects into the Studio) · \`/audit\` · \`/system\` · \`/feedback\` ·
\`/changelog\` · \`/profile\` · \`/teachers\` · \`/teachers/:key\` · \`*\`.

` +
  s.slice(b);

const c = s.indexOf("**\`services/api\` — 11 route modules**");
const d = s.indexOf("\`content\` (28 Sep 2026) took over");
if (c < 0 || d < 0) throw new Error("services");
s =
  s.slice(0, c) +
  "**`services/api` — 21 route modules (9 Oct 2026)**: `assessments` `attempts` `auth` `chat` `console`\n`content` `cosmetics` `feedback` `figures` `items` `journeys` `live` `moons` `passwords` `profile` `progress`\n`stages` `subjects` `submissions` `teachers` `working-copy` (the earlier 11 were `assessments` `attempts`\n`auth` `console` `content` `cosmetics` `feedback` `items` `live` `stages` `submissions`).\n" +
  s.slice(d);

writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("ok");
