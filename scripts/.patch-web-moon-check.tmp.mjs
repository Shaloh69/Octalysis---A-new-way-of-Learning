// scratch: the student app's graded moon: Enter goes to the CHECK; practice is one step lower.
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

/* ------------------------------------------------------------------ api */
patch("apps/web/src/lib/api.ts", [
  [`  Cosmetics,\n  Profile,\n} from "@octa/contracts";`, `  Cosmetics,\n  MoonCheck,\n  Profile,\n} from "@octa/contracts";`],
  [
    `export interface MoonFacts {
  id: string;`,
    `export interface MoonFacts {
  id: string;
  /** Sat as a graded check (docs/GRADED-MOONS-PLAN.md): Enter goes to the check, practice is beside it. */
  graded: boolean;`,
  ],
  [
    `  /* ---- the student's own profile and picture (docs/PROFILES-PLAN.md) ---- */`,
    `  /** A graded moon's paper: the assessment to open, and where this student stands. Starts nothing. */
  moonCheck: (objectiveId: string) =>
    request<MoonCheck>(\`/api/v1/objectives/\${encodeURIComponent(objectiveId)}/check\`, { method: "POST" }),

  /* ---- the student's own profile and picture (docs/PROFILES-PLAN.md) ---- */`,
  ],
]);

/* ------------------------------------------------------------------ the map */
patch("apps/web/src/map/StarMap.tsx", [
  [
    `  // A moon's journey: its planet open and a question to practise (3.7a).
  const moonEnter =
    sel && selMoon && sel.state !== "locked" && (selMoon.questions > 0 || selMoon.mastered)
      ? \`/app/stage/\${sel.id}/moon/\${selMoon.id}\`
      : null;
  const enterTo = selMoon ? moonEnter : planetEnter;
  useKeyHints("map", [
    ...(enterTo ? [{ key: "Enter", cap: "Enter", label: "Enter journey", run: () => nav(enterTo) }] : []),`,
    `  // A moon's journey: its planet open and a question to practise (3.7a).
  const moonJourney =
    sel && selMoon && sel.state !== "locked" && (selMoon.questions > 0 || selMoon.mastered)
      ? \`/app/stage/\${sel.id}/moon/\${selMoon.id}\`
      : null;
  // A GRADED moon's main way in is its CHECK (docs/GRADED-MOONS-PLAN.md, instructor 8 Oct 2026:
  // "when entering moons, instead of auto checks it defaults to [practice]"): a paper, behind
  // its start prompt. Practice is still there, one step lower. It needs a live question.
  const moonCheckTo =
    sel && selMoon && selMoon.graded && sel.state !== "locked" && selMoon.questions > 0
      ? \`/app/stage/\${sel.id}/moon/\${selMoon.id}/check\`
      : null;
  const moonEnter = selMoon?.graded ? moonCheckTo : moonJourney;
  const enterTo = selMoon ? moonEnter : planetEnter;
  useKeyHints("map", [
    ...(enterTo
      ? [{ key: "Enter", cap: "Enter", label: selMoon?.graded ? "Sit the check" : "Enter journey", run: () => nav(enterTo) }]
      : []),`,
  ],
  [
    `<MoonPanel node={sel} moon={selMoon} enterTo={moonEnter} onBack={close} />`,
    `<MoonPanel node={sel} moon={selMoon} enterTo={moonEnter} practiceTo={selMoon.graded ? moonJourney : null} onBack={close} />`,
  ],
]);

patch("apps/web/src/map/body.tsx", [
  [
    `export function MoonPanel({
  node,
  moon,
  enterTo,
  onBack,
}: {
  node: StageNode;
  moon: StageNode["objectives"][number];
  enterTo: string | null;
  onBack: () => void;
}): JSX.Element {`,
    `export function MoonPanel({
  node,
  moon,
  enterTo,
  practiceTo = null,
  onBack,
}: {
  node: StageNode;
  moon: StageNode["objectives"][number];
  /** The main way in: a graded moon's CHECK, or a moon that is not graded's journey. */
  enterTo: string | null;
  /** A graded moon's practice, one step lower than its check. */
  practiceTo?: string | null;
  onBack: () => void;
}): JSX.Element {`,
  ],
  [
    `  const why =
    node.state === "locked"
      ? node.lockReason?.message ?? "This planet is locked."
      : moon.questions === 0 && !moon.mastered
        ? "This moon has no questions yet."
        : null;`,
    `  // A graded moon's check needs a live question even when the moon is mastered (a mastered moon
  // whose questions were later retired can be revisited, not sat); practice does not.
  const why =
    node.state === "locked"
      ? node.lockReason?.message ?? "This planet is locked."
      : moon.questions === 0 && (moon.graded || !moon.mastered)
        ? "This moon has no questions yet."
        : null;`,
  ],
  [
    `      {why && (
        <p className="starmap-lock" id={\`moon-why-\${moon.id}\`}>
          <LockGlyph />
          <span>{why}</span>
        </p>
      )}`,
    `      <p className="starmap-moon-game" data-moon-grading={moon.graded ? "graded" : "practice"}>
        <span className="starmap-survey-label">Grading</span>
        <span>{moon.graded ? "Graded: its check counts as one more quiz" : "Practice only: not graded"}</span>
      </p>

      {why && (
        <p className="starmap-lock" id={\`moon-why-\${moon.id}\`}>
          <LockGlyph />
          <span>{why}</span>
        </p>
      )}`,
  ],
  [
    `        {enterTo && !why ? (
          <WarpLink className="button hud-button button-primary" to={enterTo}>
            Enter journey
          </WarpLink>
        ) : (
          <button
            type="button"
            className="button hud-button button-primary"
            disabled
            aria-describedby={\`moon-why-\${moon.id}\`}
          >
            Enter journey
          </button>
        )}
        <button type="button" className="button hud-button" onClick={onBack}>`,
    `        {enterTo && !why ? (
          <WarpLink className="button hud-button button-primary" to={enterTo}>
            {moon.graded ? "Sit the check" : "Enter journey"}
          </WarpLink>
        ) : (
          <button
            type="button"
            className="button hud-button button-primary"
            disabled
            aria-describedby={\`moon-why-\${moon.id}\`}
          >
            {moon.graded ? "Sit the check" : "Enter journey"}
          </button>
        )}
        {moon.graded &&
          (practiceTo && node.state !== "locked" ? (
            <WarpLink className="button hud-button" to={practiceTo} data-practice-first="">
              Practise first
            </WarpLink>
          ) : (
            <button type="button" className="button hud-button" disabled aria-describedby={\`moon-why-\${moon.id}\`}>
              Practise first
            </button>
          ))}
        <button type="button" className="button hud-button" onClick={onBack}>`,
  ],
  [
    `      <p className="starmap-moon-rule">
        Practice, never graded. Two different questions right master this moon (it has{" "}
        <span className="mono">{moon.questions}</span>); every moon of this planet mastered opens the next one.
      </p>`,
    `      <p className="starmap-moon-rule">
        {moon.graded
          ? "The check is a paper: you start it in full screen, leaving it hands it in, you have five tries and the best counts. Practising first is not graded."
          : "Practice, not graded."}{" "}
        Two different questions right master this moon (it has <span className="mono">{moon.questions}</span>);
        every moon of this planet mastered opens the next one.
      </p>`,
  ],
]);

/* ------------------------------------------------------------------ the pages */
patch("apps/web/src/pages/StudentPages.tsx", [
  [
    `  const assessmentId = params.get("a");
  const title = params.get("t") ?? "Stage check";`,
    `  const assessmentId = params.get("a");
  const title = params.get("t") ?? "Stage check";
  // A graded moon's check opens on this same route (docs/GRADED-MOONS-PLAN.md): \`m\` names the moon,
  // so the paper says so and leaving it lands on that moon, not on the planet.
  const moon = params.get("m");`,
  ],
  [
    `    <AttemptRunner
      stageId={id}
      assessmentId={assessmentId}
      title={title}
      onLeave={() => nav(\`/app/stage/\${id}\`)}
    />
  );
}`,
    `    <AttemptRunner
      stageId={id}
      assessmentId={assessmentId}
      title={title}
      {...(moon ? { eyebrow: "Moon check" } : {})}
      onLeave={() => nav(moon ? \`/app?stage=\${id}&moon=\${encodeURIComponent(moon)}\` : \`/app/stage/\${id}\`)}
    />
  );
}

/**
 * \`/app/stage/:id/moon/:objectiveId/check\`: the way INTO a graded moon's check
 * (docs/GRADED-MOONS-PLAN.md). It asks the server for the paper (created once per
 * moon) and passes on to the ordinary check route, behind its start prompt. It starts
 * NOTHING: under hard rule 9 no attempt exists until the student presses Start there.
 * The server decides whether the moon is graded, open and has questions; a refusal is
 * said in the server's words, with the way back to the moon.
 */
export function MoonCheckEntry(): JSX.Element {
  const { id = "", objectiveId = "" } = useParams();
  const nav = useNavigate();
  const [problem, setProblem] = useState<string | null>(null);
  const back = \`/app?stage=\${id}&moon=\${encodeURIComponent(objectiveId)}\`;

  useEffect(() => {
    if (!objectiveId.startsWith(\`\${id}.\`)) {
      setProblem("That moon does not circle this planet. Go back to the map and choose it there.");
      return;
    }
    let live = true;
    api
      .moonCheck(objectiveId)
      .then((c) => {
        if (!live) return;
        nav(
          \`/app/stage/\${id}/check?a=\${encodeURIComponent(c.assessmentId)}&t=\${encodeURIComponent(c.title)}&m=\${encodeURIComponent(objectiveId)}\`,
          { replace: true },
        );
      })
      .catch((e: unknown) => {
        if (live) setProblem(e instanceof Error ? e.message : "The check did not open. Try again.");
      });
    return () => {
      live = false;
    };
  }, [id, objectiveId, nav]);

  if (problem) {
    return <ErrorState message={problem} onRetry={() => nav(back)} retryLabel="Back to the moon" />;
  }
  return (
    <section className="check-loading" aria-busy="true" data-moon-check-entry="">
      <p role="status">Opening the check for Moon {objectiveId}…</p>
    </section>
  );
}`,
  ],
  [
    `export function MoonJourneyPage(): JSX.Element {
  const { id = "", objectiveId = "" } = useParams();
  const nav = useNavigate();`,
    `export function MoonJourneyPage(): JSX.Element {
  const { id = "", objectiveId = "" } = useParams();
  const nav = useNavigate();
  const { map } = useShellData();
  // A graded moon's practice says it is not the graded paper, and offers the check.
  const graded =
    map?.nodes.find((n) => n.id === id)?.objectives.find((o) => o.id === objectiveId)?.graded === true;`,
  ],
  [
    `        stageId={id}
        journey={{ objectiveId }}
        title={\`Moon \${objectiveId}\`}`,
    `        stageId={id}
        journey={{ objectiveId, graded }}
        title={\`Moon \${objectiveId}\`}`,
  ],
]);
console.log("web pass 1 ok");
