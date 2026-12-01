// scratch: no auto-tour for automation unless forced; the page behind the tour is inert while it runs.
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

patch("apps/web/src/shell/StarShell.tsx", [
  [
    `      try {
        if (localStorage.getItem(tourKey(userId))) return;`,
    `      try {
        // An automated browser (Playwright, a screenshot job) is not a student, and the
        // tour's shield would block every script that visits the map. \`octa:tour:force\`
        // lets the tour's own spec exercise the real path.
        if (navigator.webdriver === true && localStorage.getItem("octa:tour:force") !== "1") return;
        if (localStorage.getItem(tourKey(userId))) return;`,
  ],
]);

patch("apps/web/src/shell/Tour.tsx", [
  [
    `  const titleId = useId();`,
    `  const root = useRef<HTMLDivElement>(null);
  const titleId = useId();`,
  ],
  [
    `  // Focus the primary button on each step`,
    `  // While the tour runs the rest of the page is inert: not focusable, not clickable and
  // out of the accessibility tree, so Tab and a screen reader's cursor stay with the
  // popover. (The spotlit control is still drawn; it is just not pressable until the
  // tour ends.)
  useEffect(() => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const held = [...parent.children].filter((c) => c !== root.current && !c.hasAttribute("inert"));
    for (const c of held) c.setAttribute("inert", "");
    return () => {
      for (const c of held) c.removeAttribute("inert");
    };
  }, []);

  // Focus the primary button on each step`,
  ],
  [`    <div className="tour" data-tour-root="" onKeyDown={onKey}>`, `    <div ref={root} className="tour" data-tour-root="" onKeyDown={onKey}>`],
  [`        role="dialog"
        aria-labelledby={titleId}`, `        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}`],
]);
console.log("ok");
