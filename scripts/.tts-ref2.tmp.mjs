// scratch: Lumotext's reader with highlighting, mid-playback, as a template reference
import { chromium } from "@playwright/test";
const [, , out, width = "1440"] = process.argv;
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
await page.goto("https://lumotext.com/text-to-speech", { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(2500);
await page.locator("textarea").first().fill(
  "The processor reads an instruction from memory. It decodes the instruction, working out what it asks for. " +
    "Then it fetches the operands it needs. Finally it executes the operation and writes the result. " +
    "Pipelining overlaps these stages, so a new instruction can start before the last one has finished.",
);
await page.getByRole("link", { name: /Open in the reader/i }).first().click().catch(async () => {
  await page.getByText(/Open in the reader/i).first().click();
});
await page.waitForTimeout(4000);
console.log("reader url:", page.url(), "title:", await page.title());
await page.screenshot({ path: `${out}-reader.png` });
const names = await page.getByRole("button").evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).filter(Boolean).slice(0, 30));
console.log("buttons:", JSON.stringify(names));
for (const d of await page.getByRole("button", { name: "Dismiss" }).all()) await d.click({ timeout: 3000 }).catch(() => {});
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Welcome" }).first().click({ force: true }).catch(() => {});
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Start reading" }).last().click();
await page.waitForTimeout(3000);
console.log("after start:", page.url());
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}-reader-open.png` });
const names2 = await page.getByRole("button").evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).filter(Boolean).slice(0, 40));
console.log("reader buttons:", JSON.stringify(names2));
const play = page.getByRole("button", { name: /play|listen|resume/i }).first();
if (await play.count()) {
  await play.click();
  for (const t of [1000, 2500, 4000]) {
    await page.waitForTimeout(t === 1000 ? 1000 : 1500);
    await page.screenshot({ path: `${out}-reader-${t}.png` });
  }
} else console.log("no play button");
await browser.close();
