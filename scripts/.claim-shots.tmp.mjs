// Scratch: capture the real claim flow at phone size for the student handout.
// Locally the API runs with dev auth, so the claim route exists only where
// Supabase does. The pages are the real ones; their two auth requests are
// answered with the server's own responses (services/api/src/routes/auth.ts),
// and signing in uses the local dev token in place of a Supabase session.
import { chromium } from "@playwright/test";
const OUT = "docs/handouts/claim";
const B = "http://localhost:5185";
const TOKEN = process.env.DEV_TOKEN;
const REFUSED =
  "That student ID could not be used. Check the ID on your registration form, " +
  "or ask your instructor if it has already been claimed.";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
const page = await ctx.newPage();
let claimed = false;
await page.route(/\/api\/v1\/auth\/register$/, async (route) => {
  if (!claimed) {
    claimed = true;
    return route.fulfill({ status: 200, json: { ok: true } });
  }
  return route.fulfill({ status: 403, json: { error: { code: "forbidden", message: REFUSED } } });
});

await page.goto(`${B}/login`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/1-sign-in.png` });

await page.goto(`${B}/register`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/2-claim-empty.png` });
await page.fill("#sid", "23290001");
await page.fill("#email", "student@example.com");
await page.fill("#pw", "my-long-passphrase");
await page.fill("#pw2", "my-long-passphrase");
await page.getByRole("button", { name: "Claim account" }).scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/3-claim-filled.png` });
await page.getByRole("button", { name: "Claim account" }).click();
await page.getByText("Account claimed").first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/4-claimed.png` });

await page.goto(`${B}/login`);
await page.waitForTimeout(1200);
await page.fill("#identifier", "23290001");
await page.fill("#password", "my-long-passphrase");
await page.screenshot({ path: `${OUT}/5-sign-in-filled.png` });

await page.evaluate((t) => localStorage.setItem("octa:dev-token", t), TOKEN);
await page.goto(`${B}/app`);
await page.waitForTimeout(7000);
await page.screenshot({ path: `${OUT}/6-signed-in.png` });

await page.evaluate(() => localStorage.clear());
await page.goto(`${B}/register`);
await page.waitForTimeout(1200);
await page.fill("#sid", "23290001");
await page.fill("#email", "other@example.com");
await page.fill("#pw", "another-long-pass");
await page.fill("#pw2", "another-long-pass");
await page.getByRole("button", { name: "Claim account" }).click();
await page.getByText("could not be used").first().waitFor({ timeout: 20000 });
await page.locator(".title-fault").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/7-refused.png` });
await browser.close();
console.log("captured");
