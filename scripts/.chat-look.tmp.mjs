// scratch: look at the remade chat (8 Oct 2026): the phone's list, its thread, and the desktop. Not a spec.
// usage: node scripts/.chat-look.tmp.mjs [prefix]
import { chromium, request } from "@playwright/test";
import { seedChat, S006 } from "../design/specs/_chat-fixture.ts";

const dir = "C:/Users/Shaloh/AppData/Local/Temp/claude/D--Projects-Shem-Websites-2026-2027-Octalysis/ac1071a2-ee46-4beb-bd0d-1a898103ff89/scratchpad";
const prefix = process.argv[2] ?? "chat";
const api = await request.newContext();
await seedChat(api);
const browser = await chromium.launch();

// the phone
{
  const page = await browser.newPage({ viewport: { width: 380, height: 800 } });
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), S006);
  page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
  await page.goto("http://localhost:5185/app/chat", { waitUntil: "domcontentloaded" });
  await page.locator(".chat-room-btn").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/${prefix}-380-1-list.png` });
  await page.locator(".chat-room-btn").first().click();
  await page.locator(".chat-msgs").waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/${prefix}-380-2-thread.png` });
  console.log("url after open:", page.url());
  await page.goBack();
  await page.locator(".chat-room-btn").first().waitFor();
  console.log("url after Back:", page.url(), "| thread still shown:", await page.locator(".chat-room").isVisible());
  await page.close();
}
// the desktop
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript((t) => localStorage.setItem("octa:dev-token", t), S006);
  await page.goto("http://localhost:5185/app/chat", { waitUntil: "domcontentloaded" });
  await page.locator(".chat-msgs").waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/${prefix}-1440-thread.png` });
  await page.close();
}
await browser.close();
