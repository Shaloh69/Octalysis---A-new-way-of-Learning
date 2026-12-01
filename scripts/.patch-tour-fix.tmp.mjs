// scratch: Skip beside the step count; the ? above the readout.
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

patch("apps/web/src/shell/Tour.tsx", [
  [
    `        <p className="tour-count">
          <span className="mono">{i + 1}</span> of <span className="mono">{TOUR_STEPS.length}</span>
        </p>`,
    `        <div className="tour-head">
          <p className="tour-count">
            <span className="mono">{i + 1}</span> of <span className="mono">{TOUR_STEPS.length}</span>
          </p>
          {!last && (
            <button type="button" className="tour-skip" onClick={onClose}>
              Skip the tour
            </button>
          )}
        </div>`,
  ],
  [
    `          {!last && (
            <button type="button" className="tour-skip" onClick={onClose}>
              Skip the tour
            </button>
          )}
          <span className="tour-spacer" />
          {i > 0 && (`,
    `          <span className="tour-spacer" />
          {i > 0 && (`,
  ],
]);

patch("apps/web/src/styles/tour.css", [
  [`.tour-count { margin: 0;`, `.tour-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); }\n.tour-count { margin: 0;`],
  [`/* The ? sits with What's new and Sign out, at the right of the strip. */
.star-help { margin-left: auto; }`, `/* The ? sits with What's new and Sign out, at the right of the strip, above the readout
   (a narrow strip let the registers' box cover it: found at 380, where it could not be clicked). */
.star-help { margin-left: auto; flex: none; position: relative; z-index: 1; }
.star-top .readout { min-width: 0; overflow: hidden; }`],
]);
console.log("ok");
