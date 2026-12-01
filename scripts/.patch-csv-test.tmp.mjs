import { readFileSync, writeFileSync } from "node:fs";
const f = "services/api/test/console.spec.ts";
const raw = readFileSync(f, "utf8"); const crlf = raw.includes("\r\n");
let s = raw.replace(/\r\n/g, "\n");
const a = `    // 18 gradeable stages: 00 is orientation and excluded. Then the five
    // components, each named with its syllabus weight, the final so far, and
    // how much of the grade that final covers (instructor, 28 Sep 2026).
    expect(header.split(",")).toHaveLength(3 + 18 + 5 + 2);`;
const b = `    // 18 gradeable stages: 00 is orientation and excluded. Then one column per
    // graded moon (8 Oct 2026, docs/GRADED-MOONS-PLAN.md: its check is one more
    // quiz), then the five components, each named with its syllabus weight, the
    // final so far, and how much of the grade that final covers (instructor, 28 Sep 2026).
    const cols = header.split(",");
    const moons = cols.filter((c) => c.startsWith("moon_"));
    expect(moons.length).toBeGreaterThan(0);
    for (const m of moons) expect(m).toMatch(/^moon_\d{2}\.\d+$/);
    expect(cols).toHaveLength(3 + 18 + moons.length + 5 + 2);
    expect(cols.indexOf(moons[0]!)).toBe(3 + 18);`;
if (s.split(a).length !== 2) throw new Error("no match");
s = s.replace(a, () => b);
writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
