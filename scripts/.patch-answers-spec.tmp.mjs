// scratch: at 380 the menu is a sheet behind "Open menu"; assert the menu is reachable at either width.
import { readFileSync, writeFileSync } from "node:fs";
const f = "design/specs/console-record-answers.spec.ts";
let s = readFileSync(f, "utf8");
function rep(a, b) {
  if (s.split(a).length !== 2) throw new Error("anchor: " + a.slice(0, 60));
  s = s.replace(a, b);
}
rep(
  `const toggle = (page: Page) =>`,
  `/** The console's menu: always there at 1440, a sheet behind "Open menu" at 380. */
async function menuLink(page: Page, name: string) {
  const opener = page.getByRole("button", { name: "Open menu" });
  if (await opener.isVisible()) await opener.click();
  return page.getByRole("link", { name });
}

const toggle = (page: Page) =>`,
);
rep(
  `    await expect(page.locator("nav")).toBeVisible(); // the menu is still there\n`,
  `    // the menu is still there\n    await expect(await menuLink(page, "Locks")).toBeVisible();\n`,
);
rep(
  `    await expect(page.getByRole("link", { name: "Locks" })).toBeVisible();
    await page.getByRole("link", { name: "Locks" }).click();`,
  `    const locks = await menuLink(page, "Locks");
    await expect(locks).toBeVisible();
    await locks.click();`,
);
writeFileSync(f, s);
console.log("ok");
