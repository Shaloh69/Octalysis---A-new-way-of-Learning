import { readFileSync, writeFileSync } from "node:fs";
function patch(f, pairs) {
  const raw = readFileSync(f, "utf8"); const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(f + ": " + n + " " + a.slice(0, 60)); s = s.replace(a, () => b); }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}
patch("apps/console/src/pages/studio/MoonsEditor.tsx", [[
`        className="mn-switch"
        disabled={busy}
        onClick={() => onFlip(!on)}`,
`        className="mn-switch"
        // aria-disabled, not disabled: a disabled button drops keyboard focus while the save runs and never gets it back.
        aria-disabled={busy || undefined}
        onClick={() => { if (!busy) onFlip(!on); }}`]]);
patch("apps/console/src/index.css", [[
`  .mn-switch:disabled { cursor: not-allowed; opacity: 0.55; }`,
`  .mn-switch[aria-disabled="true"] { cursor: progress; opacity: 0.55; }`]]);
patch("design/specs/console-studio-moons.spec.ts", [[
`{ description: "Explain how a write-back cache handles a dirty line", bloom: "understand", level: 5, competency: "read" }]`,
`{ description: "Explain how a write-back cache handles a dirty line", bloom: "understand", level: 5, competency: "read", graded: true }]`],
[`    await page.keyboard.press("Space");
    await expect(switchOf(page, id)).toHaveAttribute("aria-checked", "false");
    const outline`,
`    await page.keyboard.press("Space");
    await expect(switchOf(page, id)).toHaveAttribute("aria-checked", "false");
    // The save runs and finishes; the keyboard user must still be on the switch.
    await expect(page.locator("[data-toaster]")).toContainText("practice only");
    await expect(switchOf(page, id)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(switchOf(page, id)).toHaveAttribute("aria-checked", "true");
    await expect(switchOf(page, id)).toBeFocused();
    const outline`]]);
console.log("ok");
