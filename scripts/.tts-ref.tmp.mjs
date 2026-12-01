// scratch: capture a public read-aloud UI mid-playback, as a template reference
// usage: node scripts/.tts-ref.tmp.mjs <url> <outPrefix> <width> [fillText] [buttonName]
import { chromium } from "@playwright/test";
const [, , url, out, width, fill, button] = process.argv;
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
const res = await page.goto(url, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(3000);
console.log("status", res?.status(), "title", await page.title());
console.log("voices", await page.evaluate(() => speechSynthesis.getVoices().length));
await page.screenshot({ path: `${out}-full.png`, fullPage: true });
if (fill) {
  await page.locator("textarea").first().fill(fill);
  const b = page.getByRole("button", { name: button ?? "Read it aloud" }).first();
  console.log("button:", await b.count());
  if (await b.count()) {
    await b.click();
    for (const t of [800, 1600, 2600]) {
      await page.waitForTimeout(t === 800 ? 800 : t - 800);
      await page.screenshot({ path: `${out}-play-${t}.png`, fullPage: false });
    }
    console.log("url after:", page.url());
  }
}
await browser.close();
