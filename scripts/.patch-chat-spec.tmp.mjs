// scratch: web-chat.spec.ts for the two-screen phone chat (8 Oct 2026).
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs, all = false) {
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (all ? n < 1 : n !== 1) throw new Error(`${f}: expected ${all ? ">=1" : 1}, got ${n}: ${a.slice(0, 80)}`);
    s = s.split(a).join(b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

patch("design/specs/web-chat.spec.ts", [[`await thread(page).click();`, `await openThread(page);`]], true);
patch("design/specs/web-chat.spec.ts", [
  [
    `async function chat(page: Page, token = S006, query = ""): Promise<void> {
  await signIn(page, token);
  await page.goto(\`/app/chat\${query}\`, { waitUntil: "domcontentloaded" });
  await page.locator(".chat-msgs, .chat-empty").first().waitFor({ timeout: 15_000 });
}`,
    `/** A phone (under 900) is two screens: the rooms, then one room. A desktop shows both. */
const phone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900;

/** Open the chat as a person does: on a phone, the list first, then the section's room. */
async function chat(page: Page, token = S006, query = ""): Promise<void> {
  await signIn(page, token);
  await page.goto(\`/app/chat\${query}\`, { waitUntil: "domcontentloaded" });
  if (phone(page) && !query.includes("room=")) {
    await page.locator(".chat-room-btn").first().click();
  }
  await page.locator(".chat-msgs, .chat-empty").first().waitFor({ timeout: 15_000 });
}

/** The private thread: on a phone, back to the rooms first, then the row. */
async function openThread(page: Page): Promise<void> {
  if (phone(page)) await page.locator(".chat-back").click();
  await thread(page).click();
  await page.locator(".chat-msgs, .chat-empty").first().waitFor({ timeout: 15_000 });
}`,
  ],
  [
    `    await chat(page);
    const rooms = page.locator(".chat-room-btn");
    await expect(rooms).toHaveCount(2);
    await expect(rooms.nth(0)).toContainText("BSCPE - 4");
    await expect(rooms.nth(0)).toHaveAttribute("aria-current", "true");`,
    `    await chat(page);
    // A phone shows one screen at a time: the rooms are the other screen.
    if (phone(page)) await page.locator(".chat-back").click();
    const rooms = page.locator(".chat-room-btn");
    await expect(rooms).toHaveCount(2);
    await expect(rooms.nth(0)).toContainText("BSCPE - 4");
    if (!phone(page)) await expect(rooms.nth(0)).toHaveAttribute("aria-current", "true");`,
  ],
  [
    `test.describe("/app/chat — what the page owes", () => {`,
    `test.describe("/app/chat — Messenger's two screens on a phone", () => {
  test("a phone opens on the rooms, with no mission panel; a room fills the screen; Back returns", async ({ page }, info) => {
    test.skip(wide(info), "phone behaviour");
    await signIn(page, S006);
    await page.goto("/app/chat", { waitUntil: "domcontentloaded" });
    await page.locator(".chat-room-btn").first().waitFor({ timeout: 15_000 });
    // Screen one: rooms only. Each row has a face, a name and a line.
    await expect(page.locator(".chat-room")).toBeHidden();
    await expect(page.locator(".mission")).toBeHidden();
    await expect(page.locator(".chat-room-btn").first().locator(".avatar")).toBeVisible();
    // The tabs stay: this is a hub screen.
    await expect(page.locator("nav[aria-label=Main]")).toBeVisible();

    await page.locator(".chat-room-btn").first().click();
    await page.locator(".chat-msgs, .chat-empty").first().waitFor();
    await expect(page).toHaveURL(/room=/);
    // Screen two: ONE room. The top strip, the tabs, the mission panel and the key hints are gone.
    await expect(page.locator(".chat-rooms")).toBeHidden();
    for (const gone of [".star-top", "nav[aria-label=Main]", ".mission", ".keyhints"]) {
      await expect(page.locator(gone), gone).toBeHidden();
    }
    // It fills the screen: the room is the viewport tall, with the composer on it.
    const vh = page.viewportSize()!.height;
    const box = (await page.locator(".chat-room").boundingBox())!;
    expect(Math.abs(box.height - vh)).toBeLessThanOrEqual(2);
    const compose = (await page.locator(".chat-compose").boundingBox())!;
    expect(compose.y + compose.height).toBeLessThanOrEqual(vh + 1);
    // The header is slim: the back arrow, a face, the room's name and who is in it.
    const head = (await page.locator(".chat-room-head").boundingBox())!;
    expect(head.height).toBeLessThanOrEqual(80);
    await expect(page.locator(".chat-back")).toBeVisible();

    // The arrow and the browser's own Back both return to the rooms.
    await page.locator(".chat-back").click();
    await expect(page.locator(".chat-room")).toBeHidden();
    await page.locator(".chat-room-btn").first().click();
    await page.locator(".chat-msgs, .chat-empty").first().waitFor();
    await page.goBack();
    await expect(page.locator(".chat-room-btn").first()).toBeVisible();
    await expect(page.locator(".chat-room")).toBeHidden();
  });

  test("opening the rooms reads nothing: only opening a room marks it read", async ({ page, request }, info) => {
    test.skip(wide(info), "phone behaviour");
    await signIn(page, S006);
    const before = await request.get(\`\${API}/api/v1/chat/unread\`, { headers: { authorization: \`Bearer \${S006}\` } });
    expect(before.ok()).toBe(true);
    await page.goto("/app/chat", { waitUntil: "domcontentloaded" });
    await page.locator(".chat-room-btn").first().waitFor();
    await page.waitForTimeout(800);
    const after = await request.get(\`\${API}/api/v1/chat/unread\`, { headers: { authorization: \`Bearer \${S006}\` } });
    expect((await after.json()).mentions).toBe((await before.json()).mentions);
  });

  test("a desktop shows the rooms and the room side by side, the first one open", async ({ page }, info) => {
    test.skip(!wide(info), "desktop behaviour");
    await chat(page);
    await expect(page.locator(".chat-rooms")).toBeVisible();
    await expect(page.locator(".chat-room")).toBeVisible();
    await expect(page.locator(".chat-back")).toBeHidden();
    await expect(page.locator("nav[aria-label=Main]")).toBeVisible();
  });
});

test.describe("/app/chat — what the page owes", () => {`,
  ],
]);
console.log("ok");
