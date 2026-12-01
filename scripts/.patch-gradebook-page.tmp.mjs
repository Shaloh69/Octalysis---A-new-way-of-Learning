// scratch: the gradebook page's third view.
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

patch("apps/console/src/pages/GradebookPage.tsx", [
  [
    `const VIEWS: Array<[View, string]> = [
  ["final", "Final grade"],
  ["stages", "Stage checks"],
];`,
    `const VIEWS: Array<[View, string]> = [
  ["final", "Final grade"],
  ["stages", "Stage checks"],
  ["moons", "Moon checks"],
];

/** More moon columns than this do not fit a card as a table, however wide: the list shows them. */
const MOON_TABLE_MAX = 18;`,
  ],
  [
    `            ) : wide ? (
              <GridTable book={book} rows={rows} view={view} />
            ) : (`,
    `            ) : view !== "final" && columnsOf(book, view).length === 0 ? (
              <NoColumns view={view} />
            ) : wide && (view !== "moons" || columnsOf(book, view).length <= MOON_TABLE_MAX) ? (
              <GridTable book={book} rows={rows} view={view} />
            ) : (`,
  ],
]);
let s = readFileSync("apps/console/src/pages/GradebookPage.tsx", "utf8");
const crlf = s.includes("\r\n");
s = s.replace(/\r\n/g, "\n");
const m = s.match(/import \{[^}]*\} from "\.\/gradebook\/Grid";/);
if (!m) throw new Error("grid import not found");
const names = m[0];
if (!names.includes("columnsOf")) {
  s = s.replace(names, names.replace("{", "{ columnsOf, NoColumns,").replace("{ columnsOf, NoColumns, ", "{ columnsOf, NoColumns, "));
}
writeFileSync("apps/console/src/pages/GradebookPage.tsx", crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("gradebook page ok");
