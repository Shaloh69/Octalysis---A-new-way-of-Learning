// scratch: focus returns to the ? even when the tour started by itself; the tour spec's token and a light start.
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
    `  useEffect(() => {
    const back = was.current;
    return () => {
      if (back instanceof HTMLElement && document.contains(back)) back.focus();
    };
  }, []);`,
    `  useEffect(() => {
    const back = was.current;
    return () => {
      // Where focus was; or, if the tour started by itself and nothing had it, the ?
      // that brings the tour back, so the next Tab is somewhere sensible.
      const to =
        back instanceof HTMLElement && back !== document.body && document.contains(back)
          ? back
          : document.querySelector<HTMLElement>('[data-tour="help"]');
      to?.focus();
    };
  }, []);`,
  ],
]);

patch("design/specs/web-tour.spec.ts", [
  [
    `    ([t, f]) => {
      localStorage.setItem("octa:dev-token", t as string);
      if (f) localStorage.setItem("octa:tour:force", "1");
    },`,
    `    ([t, f]) => {
      // Only if not already signed in: a test that switches student must keep its switch on reload.
      if (!localStorage.getItem("octa:dev-token")) localStorage.setItem("octa:dev-token", t as string);
      if (f) localStorage.setItem("octa:tour:force", "1");
    },`,
  ],
  [
    `const next = (page: Page) =>`,
    `/**
 * The same tour, started from the ? on a light route. The map is a heavy 3D scene and
 * a nine-step loop of measurements on it outruns the timeout in headless software
 * rendering; the tour is the shell's, so any star route shows the same one.
 */
async function startedLight(page: Page): Promise<void> {
  await open(page, "/app/settings");
  await page.locator(".star-help").click();
  await page.locator("[data-tour-root]").waitFor();
}

const next = (page: Page) =>`,
  ],
]);

// the gate loops use the light start
let s = readFileSync("design/specs/web-tour.spec.ts", "utf8");
const gate = s.indexOf('test.describe("the tour — the six gate assertions"');
const owes = s.indexOf('test.describe("the tour — what it owes"');
if (gate < 0 || owes < 0) throw new Error("describe anchors");
const head = s.slice(0, gate);
const mid = s.slice(gate, owes).split("await started(page);").join("await startedLight(page);").replace("await started(calm);", "await startedLight(calm);");
const tail = s.slice(owes);
writeFileSync("design/specs/web-tour.spec.ts", head + mid + tail);
console.log("ok");
