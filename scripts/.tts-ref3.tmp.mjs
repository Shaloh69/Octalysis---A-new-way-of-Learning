// scratch: capture miniwebtool's TTS reader mid-playback. Headless Chromium has no
// voices, so speechSynthesis is replaced by one that fires word boundaries the way
// a real voice does: the page's own highlight and progress UI then render.
import { chromium } from "@playwright/test";
const [, , out, width = "1440"] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
await page.addInitScript(() => {
  const voices = [{ name: "Fake English", lang: "en-US", localService: true, default: true, voiceURI: "f" }];
  let timers = [];
  const synth = {
    speaking: false, paused: false, pending: false,
    speak(u) {
      synth.speaking = true;
      u.onstart?.({ charIndex: 0 });
      u.dispatchEvent?.(new Event("start"));
      const words = [...u.text.matchAll(/\S+/g)];
      words.forEach((m, i) => {
        timers.push(setTimeout(() => {
          const e = { name: "word", charIndex: m.index, charLength: m[0].length, elapsedTime: i * 300, utterance: u };
          u.onboundary?.(e);
        }, 300 * i));
      });
      timers.push(setTimeout(() => { synth.speaking = false; u.onend?.({}); }, 300 * words.length + 200));
    },
    cancel() { timers.forEach(clearTimeout); timers = []; synth.speaking = false; },
    pause() { synth.paused = true; }, resume() { synth.paused = false; },
    getVoices: () => voices, addEventListener() {}, removeEventListener() {}, onvoiceschanged: null,
  };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, get: () => synth });
});
const res = await page.goto("https://miniwebtool.com/text-to-speech-reader/", { waitUntil: "load", timeout: 60000 });
console.log("status", res?.status(), "title", await page.title());
await page.waitForTimeout(2500);
const names = await page.getByRole("button").evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 40)).filter(Boolean));
console.log("buttons:", JSON.stringify(names));
const play = page.locator("button", { hasText: /^\s*(▶|Play)/i }).first();
console.log("play count", await play.count());
await play.scrollIntoViewIfNeeded();
await play.click();
for (const t of [1, 2, 3]) {
  await page.waitForTimeout(1500);
  await play.evaluate((el) => el.closest("form, section, .card, div")?.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${out}-play${t}.png` });
}
await browser.close();
