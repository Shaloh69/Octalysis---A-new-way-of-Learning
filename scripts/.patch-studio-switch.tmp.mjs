// scratch: the Studio's Graded switch (docs/GRADED-MOONS-PLAN.md), on the moons editor.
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

patch("apps/console/src/pages/studio/MoonsEditor.tsx", [
  [
    `interface Fields {
  description: string;
  bloom: (typeof BLOOMS)[number];
  level: number;
  competency: (typeof COMPETENCIES)[number];
}`,
    `interface Fields {
  description: string;
  bloom: (typeof BLOOMS)[number];
  level: number;
  competency: (typeof COMPETENCIES)[number];
  /** Graded: its check counts as one more quiz. Only the add form edits it; a row has its own switch. */
  graded: boolean;
}

/** The switch as it will be once published: a waiting change wins over the live moon's. */
const gradedOf = (m: StudioMoon): boolean => (m.pending?.action === "edit" && m.pending.graded !== null ? m.pending.graded : m.graded);`,
  ],
  [
    `  competency: (m.pending?.action === "edit" ? m.pending.competency : null) ?? m.competency ?? "read",
});`,
    `  competency: (m.pending?.action === "edit" ? m.pending.competency : null) ?? m.competency ?? "read",
  graded: gradedOf(m),
});`,
  ],
  [
    `          initial={{ description: "", bloom: "understand", level: 3, competency: "read" }}
          onCancel={() => setAdding(false)}
          onSubmit={async (f) => {
            const r = await api.addMoon(stageId, { description: f.description, bloom: f.bloom, level: f.level, competency: f.competency });`,
    `          initial={{ description: "", bloom: "understand", level: 3, competency: "read", graded: true }}
          withGraded
          onCancel={() => setAdding(false)}
          onSubmit={async (f) => {
            const r = await api.addMoon(stageId, { description: f.description, bloom: f.bloom, level: f.level, competency: f.competency, graded: f.graded });`,
  ],
  [
    `              await api.saveMoonPending(m.id, {
                action: "edit", version: m.pending?.version ?? 0,
                description: next.description, bloom: next.bloom, level: next.level, competency: next.competency,
              });`,
    `              await api.saveMoonPending(m.id, {
                action: "edit", version: m.pending?.version ?? 0,
                description: next.description, bloom: next.bloom, level: next.level, competency: next.competency,
                // Always sent: a wording edit must not drop a flip already waiting to publish.
                graded: f.graded,
              });`,
  ],
  [
    `              {f.bloom} · {f.competency} · ring <span className="num">{f.level}</span>
              {" · "}`,
    `              {f.bloom} · {f.competency} · ring <span className="num">{f.level}</span>
              {" · "}
              {f.graded ? "graded" : "practice only"}
              {" · "}`,
  ],
  [
    `            {!retired ? (
              <div className="mn-actions">
                <Button size="sm" variant="outline" onClick={onEdit} disabled={busy} aria-label={\`Edit moon \${m.id}\`}>Edit</Button>`,
    `            {!retired && m.pending?.action !== "retire" ? (
              <GradedSwitch
                m={m}
                busy={busy}
                onFlip={(next) => {
                  // Flipping back to what is live, with no wording change waiting, simply drops the change.
                  const wording =
                    m.pending?.action === "edit" &&
                    (m.pending.description !== m.description || (m.pending.bloom ?? m.bloom) !== m.bloom ||
                      (m.pending.level ?? m.level) !== m.level || (m.pending.competency ?? m.competency) !== m.competency);
                  if (next === m.graded && m.pending && !wording) {
                    return void run(\`Moon \${m.id} grading kept\`, "It is graded as it was. Nothing waits to publish.", () => api.discardMoonPending(m.id));
                  }
                  void run(
                    next ? \`Moon \${m.id} will be graded\` : \`Moon \${m.id} will be practice only\`,
                    next
                      ? "Its check counts as one more quiz once you publish."
                      : "Its check leaves the gradebook once you publish. Every sitting is kept.",
                    () => api.saveMoonPending(m.id, { action: "edit", version: m.pending?.version ?? 0, ...fieldsOnly(f), graded: next }),
                  );
                }}
              />
            ) : null}
            {!retired ? (
              <div className="mn-actions">
                <Button size="sm" variant="outline" onClick={onEdit} disabled={busy} aria-label={\`Edit moon \${m.id}\`}>Edit</Button>`,
  ],
  [
    `/* -------------------------------------------------------------------- form */

function MoonForm({ legend, submitLabel, note, initial, onSubmit, onCancel }: {
  legend: string;
  submitLabel: string;
  note: string;
  initial: Fields;
  onSubmit: (f: Fields) => Promise<void>;
  onCancel: () => void;
}) {`,
    `/** A moon's wording fields without its switch (the pending change names the switch itself). */
const fieldsOnly = ({ description, bloom, level, competency }: Fields) => ({ description, bloom, level, competency });

/**
 * The Graded control, on the moon (docs/GRADED-MOONS-PLAN.md; instructor 8 Oct 2026: "add a
 * control for each moon to be able [to say] if graded or not"). A switch: pressing it stages a
 * change, and nothing reaches students or the gradebook until Publish. The state is a WORD and a
 * position, never colour alone. Template: shadcn's Switch (design/templates/console/studio-moons/).
 */
function GradedSwitch({ m, busy, onFlip }: { m: StudioMoon; busy: boolean; onFlip: (next: boolean) => void }) {
  const on = gradedOf(m);
  const waiting = m.pending?.action === "edit" && m.pending.graded !== null;
  return (
    <div className="mn-grading" data-moon-grading={on ? "graded" : "practice"} data-grading-waiting={waiting ? "" : undefined}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={\`Moon \${m.id} is graded\`}
        className="mn-switch"
        disabled={busy}
        onClick={() => onFlip(!on)}
      >
        <span className="mn-switch-track" aria-hidden="true"><span className="mn-switch-thumb" /></span>
        <span className="mn-switch-word">{on ? "Graded" : "Practice only"}</span>
      </button>
      <span className="ct-faint">
        {on
          ? "Students sit its check; it counts as one more quiz, like a stage check."
          : "Students can only practise it; nothing on it counts toward the grade."}
        {waiting ? <> <Badge tone="info">Grading change waiting to publish</Badge></> : null}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------- form */

function MoonForm({ legend, submitLabel, note, initial, withGraded = false, onSubmit, onCancel }: {
  legend: string;
  submitLabel: string;
  note: string;
  initial: Fields;
  /** The add form asks whether the new moon is graded; an edit leaves it to the row's switch. */
  withGraded?: boolean;
  onSubmit: (f: Fields) => Promise<void>;
  onCancel: () => void;
}) {`,
  ],
  [
    `      <p className="ct-faint">{note}</p>
      {error ?`,
    `      {withGraded ? (
        <label className="mn-graded-field">
          <input type="checkbox" checked={f.graded} onChange={(e) => setF({ ...f, graded: e.target.checked })} />
          <span>
            <span className="font-medium">Graded</span>
            <span className="ct-faint block">Students sit its check and it counts as one more quiz. Leave it off for practice only.</span>
          </span>
        </label>
      ) : null}
      <p className="ct-faint">{note}</p>
      {error ?`,
  ],
  [
    `            const verb = m.pending?.action === "retire" ? "retire" : m.status === "draft" ? "go live" : "change wording";`,
    `            const flips = m.pending?.action === "edit" && m.pending.graded !== null;
            const verb =
              m.pending?.action === "retire"
                ? "retire"
                : m.status === "draft"
                  ? "go live"
                  : flips
                    ? \`\${m.pending!.graded ? "become graded" : "stop being graded"}\${m.pending!.description !== m.description ? " and change wording" : ""}\`
                    : "change wording";`,
  ],
  [
    `              {preview.gamesRemoved.map((g) => (`,
    `              {preview.grading.length > 0 ? (
                <li data-grading>
                  <span className="font-medium">The gradebook changes.</span>{" "}
                  {preview.grading.filter((g) => g.graded).length > 0
                    ? \`\${preview.grading.filter((g) => g.graded).map((g) => g.id).join(", ")} start counting as a quiz. \`
                    : ""}
                  {preview.grading.filter((g) => !g.graded).length > 0
                    ? \`\${preview.grading.filter((g) => !g.graded).map((g) => g.id).join(", ")} stop counting. \`
                    : ""}
                  Every sitting is kept; turning a moon back on brings its marks back.
                </li>
              ) : null}
              {preview.gamesRemoved.map((g) => (`,
  ],
]);

patch("apps/console/src/index.css", [
  [
    `  .mn-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }`,
    `  .mn-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }
  /* The Graded switch (docs/GRADED-MOONS-PLAN.md): a word and a position, never colour alone. */
  .mn-grading { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin-top: var(--space-2); }
  .mn-switch {
    display: inline-flex; align-items: center; gap: var(--space-2); min-height: 2.25rem; padding: 0 var(--space-1);
    font: inherit; font-size: var(--text-sm); font-weight: 600; color: var(--ink);
    background: none; border: 0; border-radius: var(--radius-md); cursor: pointer;
  }
  .mn-switch:focus-visible { outline: var(--border-thick) solid var(--accent-ring); outline-offset: 2px; }
  .mn-switch:disabled { cursor: not-allowed; opacity: 0.55; }
  .mn-switch-track {
    position: relative; flex: none; inline-size: 2.5rem; block-size: 1.4rem; border-radius: var(--radius-full);
    background: var(--surface-3); border: var(--border-hair) solid var(--line-strong);
    transition: background-color var(--dur-fast) var(--ease-out);
  }
  .mn-switch-thumb {
    position: absolute; inset-block-start: 50%; inset-inline-start: 0.15rem; inline-size: 1rem; block-size: 1rem;
    border-radius: var(--radius-full); background: var(--ink-muted); transform: translateY(-50%);
    transition: inset-inline-start var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
  }
  .mn-switch[aria-checked="true"] .mn-switch-track { background: var(--accent); border-color: var(--accent); }
  .mn-switch[aria-checked="true"] .mn-switch-thumb { inset-inline-start: 1.25rem; background: var(--accent-fg); }
  .mn-graded-field { display: flex; align-items: flex-start; gap: var(--space-2); font-size: var(--text-sm); color: var(--ink); }
  .mn-graded-field input { margin-top: var(--space-1); }
  @media (prefers-reduced-motion: reduce) { .mn-switch-track, .mn-switch-thumb { transition: none; } }`,
  ],
]);
console.log("studio switch ok");
