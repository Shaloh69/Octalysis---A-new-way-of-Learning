// scratch: the specs that asserted a moon's "Enter journey" (it is now the CHECK for a graded moon).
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

patch("design/specs/web-app.spec.ts", [
  [
    `async function moonsInEveryState(page: Page): Promise<void> {`,
    `async function moonsInEveryState(page: Page, opts: { ungraded?: string[] } = {}): Promise<void> {`,
  ],
  [
    `      if (f) Object.assign(o, { correct: f[0], mastered: f[1], questions: f[2] });
    }`,
    `      if (f) Object.assign(o, { correct: f[0], mastered: f[1], questions: f[2] });
      // Every moon is graded unless the Studio's switch says otherwise (docs/GRADED-MOONS-PLAN.md).
      if (opts.ungraded?.includes(o.id as string)) Object.assign(o, { graded: false });
    }`,
  ],
  [
    `  test("choosing a moon updates the panel in place, and Enter journey goes to its journey", async ({ page }, info) => {`,
    `  test("choosing a moon updates the panel in place; a GRADED moon's Enter is its check, with practice beside it", async ({ page }, info) => {`,
  ],
  [
    `    await expect(panel).toContainText(/Two different questions right master this moon/);
    const enter = panel.getByRole("link", { name: "Enter journey" });
    await expect(enter).toHaveAttribute("href", "/app/stage/01/moon/01.4");
    await enter.click();
    await expect(page).toHaveURL(/\\/app\\/stage\\/01\\/moon\\/01\\.4$/);
  });`,
    `    await expect(panel).toContainText(/Two different questions right master this moon/);
    // Graded (instructor, 8 Oct 2026): the main way in is the CHECK, a paper; practice is one step lower.
    await expect(panel.locator("[data-moon-grading]")).toHaveAttribute("data-moon-grading", "graded");
    await expect(panel.locator("[data-moon-grading]")).toContainText("counts as one more quiz");
    await expect(panel).toContainText(/five tries and the best counts/);
    const enter = panel.getByRole("link", { name: "Sit the check" });
    await expect(enter).toHaveAttribute("href", "/app/stage/01/moon/01.4/check");
    const practise = panel.getByRole("link", { name: "Practise first" });
    await expect(practise).toHaveAttribute("href", "/app/stage/01/moon/01.4");
    await expect(panel.getByRole("link", { name: "Enter journey" })).toHaveCount(0);
    await practise.click();
    await expect(page).toHaveURL(/\\/app\\/stage\\/01\\/moon\\/01\\.4$/);
  });

  test("a moon that is NOT graded keeps Enter journey as its only way in: practice, no check", async ({ page }, info) => {
    test.skip(!wide(info.project.name), "behaviour, one width");
    await moonsInEveryState(page, { ungraded: ["01.4"] });
    await map(page, "/app?stage=01&moon=01.4");
    const panel = page.locator(".starmap-body");
    await expect(panel.locator("[data-moon-grading]")).toHaveAttribute("data-moon-grading", "practice");
    await expect(panel.locator("[data-moon-grading]")).toContainText("Practice only: not graded");
    await expect(panel.getByRole("link", { name: "Enter journey" })).toHaveAttribute("href", "/app/stage/01/moon/01.4");
    await expect(panel.getByRole("link", { name: "Sit the check" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Practise first" })).toHaveCount(0);
    await expect(panel).toContainText(/Practice, not graded/);
  });

  test("the Enter key on a graded moon sits the check; on a moon that is not graded it enters the journey", async ({ page }, info) => {
    test.skip(!wide(info.project.name), "behaviour, one width");
    await moonsInEveryState(page, { ungraded: ["01.2"] });
    await map(page, "/app?stage=01&moon=01.4");
    const hints = page.locator(".keyhints");
    await expect(hints.getByRole("button", { name: /Sit the check/ })).toHaveCount(1);
    await expect(hints.getByRole("button", { name: /Enter journey/ })).toHaveCount(0);
    await map(page, "/app?stage=01&moon=01.2");
    await expect(hints.getByRole("button", { name: /Enter journey/ })).toHaveCount(1);
    await expect(hints.getByRole("button", { name: /Sit the check/ })).toHaveCount(0);
  });`,
  ],
  [
    `    const enter = page.locator(".starmap-body").getByRole("button", { name: "Enter journey" });
    await expect(enter).toBeDisabled();
    await expect(page.locator(".starmap-body .starmap-lock")).toHaveText("This moon has no questions yet.");
    await expect(page.getByRole("link", { name: "Enter journey" })).toHaveCount(0);`,
    `    const enter = page.locator(".starmap-body").getByRole("button", { name: "Sit the check" });
    await expect(enter).toBeDisabled();
    await expect(page.locator(".starmap-body").getByRole("button", { name: "Practise first" })).toBeDisabled();
    await expect(page.locator(".starmap-body .starmap-lock")).toHaveText("This moon has no questions yet.");
    await expect(page.getByRole("link", { name: "Sit the check" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Enter journey" })).toHaveCount(0);`,
  ],
  [
    `    await expect(page.locator(".starmap-body").getByRole("button", { name: "Enter journey" })).toBeDisabled();
    await expect(page.locator(".starmap-body .starmap-lock")).toContainText(/Unlocks when every moon of Stage 03/);`,
    `    await expect(page.locator(".starmap-body").getByRole("button", { name: "Sit the check" })).toBeDisabled();
    await expect(page.locator(".starmap-body .starmap-lock")).toContainText(/Unlocks when every moon of Stage 03/);`,
  ],
]);

patch("design/specs/web-moon-journey.spec.ts", [
  [
    `    await expect(head).toContainText(/never graded/i);
    await expect(head).toContainText(/Two different questions answered right master this moon/);`,
    `    // Every moon is graded unless switched off: its practice says so, and offers the check.
    await expect(head).toContainText(/Practice: this is not the graded check/i);
    await expect(head.locator("[data-sit-check]")).toHaveAttribute("href", \`/app/stage/\${MOON.split(".")[0]}/moon/\${MOON}/check\`);
    await expect(head).toContainText(/Two different questions answered right master this moon/);`,
  ],
]);

patch("design/specs/web-arrival.spec.ts", [
  [
    `  await page.locator(".starmap-body").getByRole("link", { name: "Enter journey" }).click();
  await page.locator(ARRIVAL).waitFor({ timeout: 10_000 });
  // Wait for the facts: the arrival fills in once the shell's stage data is there.`,
    `  // A graded moon's main way in is its check (a paper behind its own start prompt); the arrival is of the
  // planet or the moon's JOURNEY, so a moon is travelled to through "Practise first".
  await page
    .locator(".starmap-body")
    .getByRole("link", { name: opts.moon ? "Practise first" : "Enter journey" })
    .click();
  await page.locator(ARRIVAL).waitFor({ timeout: 10_000 });
  // Wait for the facts: the arrival fills in once the shell's stage data is there.`,
  ],
]);
console.log("specs patched");
