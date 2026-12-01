// scratch: save the chat reference (Chatscope's friends demo, one card) at 1440 and 380 as template artifacts.
import { chromium } from "@playwright/test";
import { copyFileSync, mkdirSync } from "node:fs";

const scratch = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
mkdirSync("design/templates/web/chat", { recursive: true });
mkdirSync("design/templates/web/tutorial", { recursive: true });
const browser = await chromium.launch();
for (const [w, h] of [[1440, 900], [380, 800]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
  const page = await ctx.newPage();
  const res = await page.goto("https://chatscope.io/demo/chat-friends/", { waitUntil: "load", timeout: 45000 });
  await page.waitForTimeout(4000);
  const card = page.locator(".cs-main-container").first();
  console.log(w, "status", res?.status(), "title", JSON.stringify(await page.title()), "cards", await page.locator(".cs-main-container").count(), "conversations", await page.locator(".cs-conversation").count());
  await card.screenshot({ path: `design/templates/web/chat/messenger-${w === 1440 ? "1440" : "380"}.png` });
  await ctx.close();
}
await browser.close();
copyFileSync(`${scratch}/driver-1440.png`, "design/templates/web/tutorial/template.png");
copyFileSync(`${scratch}/driver-380.png`, "design/templates/web/tutorial/template-380.png");
console.log("saved");
