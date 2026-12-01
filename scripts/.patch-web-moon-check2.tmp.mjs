// scratch: StudentPages imports, AttemptRunner eyebrow + graded-journey note, the route.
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

patch("apps/web/src/pages/StudentPages.tsx", [
  [`import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";`, `import { useEffect, useState } from "react";\nimport { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";\nimport { api } from "../lib/api";`],
]);

patch("apps/web/src/components/AttemptRunner.tsx", [
  [
    `  stageId: string;
  title: string;
  onLeave: () => void;
} & (
  | { assessmentId: string; journey?: undefined }
  | { journey: { objectiveId: string }; assessmentId?: undefined }
);`,
    `  stageId: string;
  title: string;
  /** What the paper is called above its title: "Stage check", or "Moon check" (a graded moon's). */
  eyebrow?: string;
  onLeave: () => void;
} & (
  | { assessmentId: string; journey?: undefined }
  | { journey: { objectiveId: string; graded?: boolean }; assessmentId?: undefined }
);`,
  ],
  [
    `export function AttemptRunner({ stageId, assessmentId, journey, title, onLeave }: Props): JSX.Element {`,
    `export function AttemptRunner({ stageId, assessmentId, journey, title, eyebrow = "Stage check", onLeave }: Props): JSX.Element {`,
  ],
  [
    `<p className="check-eyebrow">{practice ? "Moon journey · practice" : "Stage check"}</p>`,
    `<p className="check-eyebrow">{practice ? "Moon journey · practice" : eyebrow}</p>`,
  ],
  [
    `          <p className="check-rule">
            Practice, never graded. Record an answer to see at once whether it is right, and why. Two different
            questions answered right master this moon.
          </p>`,
    `          <p className="check-rule">
            {journey?.graded
              ? "Practice: this is not the graded check. "
              : "Practice, not graded. "}
            Record an answer to see at once whether it is right, and why. Two different questions answered right
            master this moon.
            {journey?.graded && (
              <>
                {" "}
                <Link className="check-check-link" to={\`/app/stage/\${stageId}/moon/\${journey.objectiveId}/check\`} data-sit-check="">
                  Sit this moon&apos;s graded check
                </Link>
              </>
            )}
          </p>`,
  ],
]);

patch("apps/web/src/App.tsx", [
  [`  CheckPage,`, `  CheckPage,\n  MoonCheckEntry,`],
  [
    `                <Route path="moon/:objectiveId" element={<MoonJourneyPage />} />`,
    `                <Route path="moon/:objectiveId" element={<MoonJourneyPage />} />
                <Route path="moon/:objectiveId/check" element={<MoonCheckEntry />} />`,
  ],
]);
console.log("web pass 2 ok");
