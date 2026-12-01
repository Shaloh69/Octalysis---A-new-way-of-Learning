// scratch: models "saving" as a flag on the crop step, so the stage never loses its picture.
import { readFileSync, writeFileSync } from "node:fs";
const f = "apps/web/src/pages/ProfilePage.tsx";
let s = readFileSync(f, "utf8");
function rep(a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`expected 1, got ${n}: ${a.slice(0, 70)}`);
  s = s.replace(a, () => b);
}
rep(`type Step =
  | { kind: "idle" }
  | { kind: "crop"; pic: Loaded; crop: Crop }
  | { kind: "saving" };`, `type Step = { kind: "idle" } | { kind: "crop"; pic: Loaded; crop: Crop; saving: boolean };`);
rep(`setStep({ kind: "crop", pic, crop: NO_CROP });`, `setStep({ kind: "crop", pic, crop: NO_CROP, saving: false });`);
rep(`    const { pic, crop } = step;
    setStep({ kind: "saving" });`, `    const { pic, crop } = step;
    setStep({ ...step, saving: true });`);
rep(`      // Back to the stage with the crop kept, so nothing the student did is lost.
      setStep({ kind: "crop", pic, crop });`, `      // Back to the stage with the crop kept, so nothing the student did is lost.
      setStep({ kind: "crop", pic, crop, saving: false });`);
rep(`              {step.kind === "idle" ? (
                <div className="prof-ring" data-ring="">
                  <Avatar avatar={profile.avatar} size="xl" />
                </div>
              ) : (
                <AvatarCropper
                  pic={step.kind === "crop" ? step.pic : (null as never)}
                  crop={step.kind === "crop" ? step.crop : NO_CROP}
                  onChange={(crop) => step.kind === "crop" && setStep({ ...step, crop })}
                />
              )}`, `              {step.kind === "crop" ? (
                <AvatarCropper pic={step.pic} crop={step.crop} onChange={(crop) => setStep({ ...step, crop })} />
              ) : (
                <div className="prof-ring" data-ring="">
                  <Avatar avatar={profile.avatar} size="xl" />
                </div>
              )}`);
rep(`                    {step.kind !== "idle" && (
                      <>
                        <button
                          type="button"
                          className="hud-button button-primary"
                          onClick={use}
                          disabled={step.kind === "saving"}
                        >
                          {step.kind === "saving" ? "Saving…" : "Use this picture"}
                        </button>
                        <button type="button" className="hud-button" onClick={() => file.current?.click()} disabled={step.kind === "saving"}>
                          Choose another
                        </button>
                        <button type="button" className="hud-button" onClick={cancel} disabled={step.kind === "saving"}>
                          Cancel
                        </button>
                      </>
                    )}`, `                    {step.kind === "crop" && (
                      <>
                        <button type="button" className="hud-button button-primary" onClick={use} disabled={step.saving}>
                          {step.saving ? "Saving…" : "Use this picture"}
                        </button>
                        <button type="button" className="hud-button" onClick={() => file.current?.click()} disabled={step.saving}>
                          Choose another
                        </button>
                        <button type="button" className="hud-button" onClick={cancel} disabled={step.saving}>
                          Cancel
                        </button>
                      </>
                    )}`);
writeFileSync(f, s);
console.log("ok");
