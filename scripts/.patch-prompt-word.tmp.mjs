// scratch: the start prompt says "moon" for a moon check.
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

patch("apps/web/src/components/AttemptRunner.tsx", [
  [
    `        refused={refused}
        onStart={() => void begin()}
        onLeave={onLeave}
      />`,
    `        refused={refused}
        place={eyebrow === "Moon check" ? "moon" : "stage"}
        onStart={() => void begin()}
        onLeave={onLeave}
      />`,
  ],
  [
    `  canFullscreen,
  refused,
  onStart,
  onLeave,
}: {
  title: string;
  canFullscreen: boolean;
  refused: boolean;`,
    `  canFullscreen,
  refused,
  place,
  onStart,
  onLeave,
}: {
  title: string;
  canFullscreen: boolean;
  refused: boolean;
  /** Where "back" goes before Start: the stage, or the moon (a graded moon's check). */
  place: "stage" | "moon";`,
  ],
  [
    `          Once it starts there is <strong>no way back</strong> to the stage until you submit. Your answers are saved`,
    `          Once it starts there is <strong>no way back</strong> to the {place} until you submit. Your answers are saved`,
  ],
  [
    `          Back to the stage
        </button>`,
    `          Back to the {place}
        </button>`,
  ],
]);
console.log("prompt ok");
