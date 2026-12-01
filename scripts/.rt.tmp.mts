import { runsOfMarkdown, runsToMarkdown, normalizeRuns } from "../apps/console/src/lib/editor-doc";
const s = process.argv[2]!;
const runs = runsOfMarkdown(s);
console.log(JSON.stringify(runs));
const md = runsToMarkdown(runs);
console.log(JSON.stringify(md));
console.log(JSON.stringify(runsOfMarkdown(md)));
