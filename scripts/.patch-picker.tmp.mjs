// scratch: the file input becomes the visible label's own control (as chat's Attach is), so it is a real tab stop.
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${f}: expected 1, got ${n}: ${a.slice(0, 70)}`);
    s = s.replace(a, () => b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\n".replace("\n", "\r\n")) : s);
}

patch("apps/web/src/pages/ProfilePage.tsx", [
  [
    `                  <input
                    ref={file}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={choose}
                  />
                  <div className="prof-actions">
                    {step.kind === "idle" && (
                      <>
                        <button type="button" className="hud-button button-primary" onClick={() => file.current?.click()}>
                          {profile.hasPicture ? "Choose another picture" : "Choose a picture"}
                        </button>`,
    `                  <div className="prof-actions">
                    {step.kind === "idle" && (
                      <>
                        <Picker className="button-primary" onPick={choose}>
                          {profile.hasPicture ? "Choose another picture" : "Choose a picture"}
                        </Picker>`,
  ],
  [
    `                        <button type="button" className="hud-button" onClick={() => file.current?.click()} disabled={step.saving}>
                          Choose another
                        </button>`,
    `                        <Picker disabled={step.saving} onPick={choose}>
                          Choose another
                        </Picker>`,
  ],
  [`  const file = useRef<HTMLInputElement>(null);\n`, ``],
  [
    `const day = (iso: string)`,
    `/**
 * "Choose a picture": a visible button-shaped label that WRAPS the real file
 * input, so the input is the control (a Tab stop, announced with the label's
 * words, Enter or Space opens the picker) and the label shows its focus. Chat's
 * Attach is built the same way.
 */
function Picker({
  children,
  onPick,
  className = "",
  disabled = false,
}: {
  children: string;
  onPick: (e: ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  disabled?: boolean;
}): JSX.Element {
  return (
    <label className={\`hud-button prof-pick \${className}\`.trim()} aria-disabled={disabled || undefined}>
      {children}
      <input
        type="file"
        className="sr-only"
        accept="image/png,image/jpeg,image/webp,image/gif"
        disabled={disabled}
        onChange={onPick}
      />
    </label>
  );
}

const day = (iso: string)`,
  ],
]);

patch("apps/web/src/styles/profile.css", [
  [`.prof-notice {`, `.prof-pick { cursor: pointer; }\n.prof-pick:has(input:focus-visible) { outline: var(--border-thick) solid var(--accent-ring); outline-offset: 2px; }\n.prof-pick[aria-disabled="true"] { cursor: not-allowed; opacity: 0.55; }\n\n.prof-notice {`],
]);

patch("packages/tokens/avatar.css", [
  [
    `.avatar-cropper-zoom input[type="range"] {
  inline-size: 100%;
  accent-color: var(--accent);
}`,
    `.avatar-cropper-zoom input[type="range"] {
  inline-size: 100%;
  accent-color: var(--accent);
  /* A native range paints a browser-default field colour; keep it on the tokens. */
  color: var(--ink);
  background: transparent;
}`,
  ],
]);

patch("design/specs/web-profile.spec.ts", [
  [
    `await expect(page.locator("[data-toaster] [role=status]")).toContainText("Your picture is removed");`,
    `await expect(page.locator("[data-toaster] [role=status]", { hasText: "Your picture is removed" })).toBeVisible();`,
  ],
]);
console.log("ok");
