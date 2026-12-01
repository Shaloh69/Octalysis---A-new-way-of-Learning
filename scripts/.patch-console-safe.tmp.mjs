// scratch: the console's two safeguards (8 Oct 2026): a page boundary, and answers normalised at the fetch.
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

patch("apps/console/src/components/AppShell.tsx", [
  [
    `        <Outlet context={identity} />
      </main>`,
    `        <PageBoundary resetKey={pathname}>
          <Outlet context={identity} />
        </PageBoundary>
      </main>`,
  ],
  [`  if (bare) return <Outlet />;`, `  if (bare) return <BareBoundary />;`],
]);

// the bare route (the projector view) needs the location for its reset key
let s = readFileSync("apps/console/src/components/AppShell.tsx", "utf8");
const crlf = s.includes("\r\n");
s = s.replace(/\r\n/g, "\n");
if (!s.includes('import { PageBoundary }')) {
  s = s.replace(`import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";`, `import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";\nimport { PageBoundary } from "./PageBoundary";`);
}
s = s.replace(`/* ------------------------------------------------------------------ the frame */`, `/** The frameless routes (the projector view) get the same safety net. */
function BareBoundary() {
  const { pathname } = useLocation();
  return (
    <PageBoundary resetKey={pathname}>
      <Outlet />
    </PageBoundary>
  );
}

/* ------------------------------------------------------------------ the frame */`);
writeFileSync("apps/console/src/components/AppShell.tsx", crlf ? s.replace(/\n/g, "\r\n") : s);

patch("apps/console/src/lib/record-view.ts", [
  [
    `/** An ordering answer or key is stored as \`a | b | c\`. */`,
    `/**
 * A recorded answer as TEXT. The API sends text now (\`answerText()\`), but the
 * stored shapes are \`{ index }\`, \`{ value }\` and \`{ order }\`, and an object
 * handed to React as a child blanks the whole page (8 Oct 2026, a real attempt
 * on the deployment). Whatever arrives is made a string or null here, once, at
 * the fetch, so no page ever sees an object where it reads a string.
 */
export function studentAnswerText(raw: unknown, options: readonly string[] = []): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") return raw === "" ? null : raw;
  if (typeof raw === "number") return String(raw);
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>;
  if (Array.isArray(a.order) && a.order.every((o) => typeof o === "string")) {
    return a.order.length === 0 ? null : (a.order as string[]).join(" | ");
  }
  if (typeof a.index === "number" && Number.isInteger(a.index) && a.index >= 0) return options[a.index] ?? null;
  if (typeof a.value === "string") return a.value === "" ? null : a.value;
  if (typeof a.value === "number") return String(a.value);
  return null;
}

/** An ordering answer or key is stored as \`a | b | c\`. */`,
  ],
]);

patch("apps/console/src/lib/api.ts", [
  [
    `  attempt: (attemptId: string) =>
    request<AttemptDetail>(\`/api/v1/console/attempts/\${encodeURIComponent(attemptId)}\`),`,
    `  attempt: (attemptId: string) =>
    request<AttemptDetail>(\`/api/v1/console/attempts/\${encodeURIComponent(attemptId)}\`).then((d) => ({
      ...d,
      // Text, whatever shape was stored: an object here blanks the page (see studentAnswerText).
      items: (d.items ?? []).map((i) => ({
        ...i,
        options: Array.isArray(i.options) ? i.options : [],
        studentAnswer: studentAnswerText(i.studentAnswer, Array.isArray(i.options) ? i.options : []),
      })),
    })),`,
  ],
]);
console.log("ok");
