// scratch: wrap each shell's page area in the RouteBoundary (CRLF-aware).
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

patch("apps/web/src/shell/BiomeShell.tsx", [
  [`import { useSitting } from "../lib/sitting";`, `import { useSitting } from "../lib/sitting";\nimport { RouteBoundary } from "../components/RouteBoundary";`],
  [
    `      <main id="main" className="biome-main">
        <Outlet />
      </main>`,
    `      <main id="main" className="biome-main">
        <RouteBoundary resetKey={pathname}>
          <Outlet />
        </RouteBoundary>
      </main>`,
  ],
]);
patch("apps/web/src/shell/StarShell.tsx", [
  [`import { Tour } from "./Tour";`, `import { Tour } from "./Tour";\nimport { RouteBoundary } from "../components/RouteBoundary";`],
  [
    `          {!isMap && <MissionPanel />}
          <Outlet />
        </main>`,
    `          {!isMap && <MissionPanel />}
          <RouteBoundary resetKey={pathname}>
            <Outlet />
          </RouteBoundary>
        </main>`,
  ],
]);
console.log("boundary wired");
