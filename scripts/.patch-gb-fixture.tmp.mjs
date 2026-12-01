import { readFileSync, writeFileSync } from "node:fs";
function patch(f, pairs) {
  const raw = readFileSync(f, "utf8"); const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(f + ": " + n + " " + a.slice(0, 60)); s = s.replace(a, () => b); }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}
patch("design/specs/_gradebook-fixture.ts", [
[` * Options make the states a seeded database cannot: a failed load, a slow one,
 * an empty roster, a course with nothing marked, and a failed CSV.`,
` * Options make the states a seeded database cannot: a failed load, a slow one,
 * an empty roster, a course with nothing marked, a failed CSV, and \`moons: n\`,
 * which gives the class n graded moon checks sat (docs/GRADED-MOONS-PLAN.md): the
 * seed has none, so the Moon checks view is otherwise its honest empty state.`],
[`  checks: Record<string, Pct>; components: Record<Key, Pct>; unmarked: number; final: Pct;
}`,
`  checks: Record<string, Pct>; moonChecks?: Record<string, Pct>; components: Record<Key, Pct>; unmarked: number; final: Pct;
}`],
[`  classAverage: { checks: Record<string, Pct>; components: Record<Key, Pct>; final: Pct };`,
`  moons?: Array<{ id: string; title: string }>;
  classAverage: { checks: Record<string, Pct>; moons?: Record<string, Pct>; components: Record<Key, Pct>; final: Pct };`],
[`  csvFail?: boolean;
}`,
`  csvFail?: boolean;
  /** Give the class this many graded moon checks, sat. The first moon is left unsat by the first student. */
  moons?: number;
}

export const MOON_IDS = (n: number) =>
  Array.from({ length: n }, (_, i) => \`\${String((i % 7) + 1).padStart(2, "0")}.\${Math.floor(i / 7) + 1}\`);

/** n graded moon checks, sat by everyone; FIX.first has not sat the first, and one student has a real 0 on the second. */
function withMoons(b: Book, n: number): Book {
  const ids = MOON_IDS(n);
  b.moons = ids.map((id) => ({ id, title: \`Moon \${id}: a graded moon of the course\` }));
  b.classAverage.moons = {};
  b.students.forEach((s, si) => {
    s.moonChecks = {};
    ids.forEach((id, mi) => {
      const first = s.studentId === FIX.first.studentId;
      s.moonChecks![id] = first && mi === 0 ? null : s.studentId === FIX.zero.studentId && mi === 1 ? 0 : 40 + ((si * 7 + mi * 13) % 61);
    });
  });
  for (const id of ids) {
    const xs = b.students.map((s) => s.moonChecks![id] ?? null).filter((x): x is number => x !== null);
    b.classAverage.moons[id] = xs.length ? r1(xs.reduce((a, c) => a + c, 0) / xs.length) : null;
  }
  return b;
}`],
[`    if (opts.nothingMarked) book = nothingMarked(book);`,
`    if (opts.nothingMarked) book = nothingMarked(book);
    if (opts.moons) book = withMoons(book, opts.moons);`],
]);
