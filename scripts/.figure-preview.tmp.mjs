// Scratch: render content/figures/<id>.svg on the paper and a console theme, at 380 and 1440.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const ids = process.argv.slice(2);
const css = ["packages/tokens/tokens.css", "packages/tokens/looks.css", "packages/tokens/figure.css"].map((f) => readFileSync(f, "utf8")).join("\n");
const browser = await chromium.launch();
for (const id of ids) {
  const svg = readFileSync(`content/figures/${id}.svg`, "utf8");
  for (const width of [380, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 400 } });
    const col = width === 380 ? "300px" : "34rem";
    await page.setContent(`<!doctype html><html><head><style>${css}
      body{margin:0;display:flex;flex-wrap:wrap;gap:16px;padding:16px;font-family:sans-serif}
      .box{width:${col};padding:12px;border:1px solid #888}</style></head><body>
      <div data-paper class="box"><div class="fig-svg">${svg}</div></div>
      <div data-theme="phosphor" class="box" style="background:var(--surface-0)"><div class="fig-svg">${svg}</div></div>
      </body></html>`);
    await page.screenshot({ path: `C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/b4efc92b-4c7e-46aa-aa37-692005b46922/scratchpad/fig-${id}-${width}.png`, fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log("rendered", ids.join(", "));
