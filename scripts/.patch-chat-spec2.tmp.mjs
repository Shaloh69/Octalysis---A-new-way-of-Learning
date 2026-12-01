import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  let s = readFileSync(f, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(f + " missing: " + a.slice(0, 70));
    s = s.split(a).join(b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

patch("design/specs/console-chat.spec.ts", [
  // open(): a room by default, or the list
  [
    `async function open(page: Page, query = ""): Promise<void> {
  await signIn(page, STAFF);
  await page.goto(\`\${CONSOLE_URL}/chat\${query}\`, { waitUntil: "domcontentloaded" });
  await page.locator(".ch-msgs, .ch-empty").first().waitFor({ timeout: 15_000 });
}`,
    `/**
 * Below 52rem the page is two screens (Messenger's shape; SPEC.md "As remade"): the rooms,
 * then one room. \`mode: "room"\` opens a room (at 380 through \`?room=\`, as a tap on it would);
 * \`"list"\` opens the rooms. Wide, both are the same page, the first room open.
 */
async function open(page: Page, query = "", mode: "room" | "list" = "room"): Promise<void> {
  await signIn(page, STAFF);
  const narrow = !wide(test.info().project.name);
  const q = narrow && mode === "room" && !query.includes("room=") ? \`\${query ? query + "&" : "?"}room=\${section}\` : query;
  await page.goto(\`\${CONSOLE_URL}/chat\${q}\`, { waitUntil: "domcontentloaded" });
  await page.locator(mode === "list" && narrow ? ".ch-rooms" : ".ch-msgs, .ch-empty").first().waitFor({ timeout: 15_000 });
}

/** Back to the rooms where the page is two screens; nothing to do where it is one. */
async function toList(page: Page): Promise<void> {
  if (!wide(test.info().project.name)) {
    await page.getByRole("button", { name: "Back to rooms" }).click();
    await page.locator(".ch-rooms").waitFor();
  }
}`,
  ],
  // gates 1, 2, 5: the tabs are on the list screen
  [
    `    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Attachments" }).click();
    await page.locator(".ch-card").waitFor();
    expect(await clippedElements(page), "attachments").toEqual([]);`,
    `    await page.keyboard.press("Escape");
    await toList(page);
    expect(await clippedElements(page), "the rooms").toEqual([]);
    await page.getByRole("tab", { name: "Attachments" }).click();
    await page.locator(".ch-card").waitFor();
    expect(await clippedElements(page), "attachments").toEqual([]);`,
  ],
  [
    `    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await page.getByRole("tab", { name: "Attachments" }).click();`,
    `    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await toList(page);
    expect(await horizontalOverflow(page), "the rooms").toBeLessThanOrEqual(0);
    await page.getByRole("tab", { name: "Attachments" }).click();`,
  ],
  [
    `    expect(await offTokenStyles(page), "room").toEqual([]);
    await page.getByRole("tab", { name: "Attachments" }).click();`,
    `    expect(await offTokenStyles(page), "room").toEqual([]);
    await toList(page);
    expect(await offTokenStyles(page), "the rooms").toEqual([]);
    await page.getByRole("tab", { name: "Attachments" }).click();`,
  ],
  // the rooms
  [
    `    await open(page);
    const rooms = page.getByRole("navigation", { name: "Rooms" });
    await expect(rooms.locator(".ch-room").first()).toContainText("BSCPE - 4");
    await expect(rooms.locator(".ch-room", { hasText: "Kristine Joy Montebon" })).toContainText("232129006");
    // The room being read has nothing "new": opening it marked it read.
    await expect(rooms.locator('.ch-room[aria-current="true"] .ch-room-count')).toHaveCount(0);`,
    `    await open(page, "", "list");
    const rooms = page.getByRole("navigation", { name: "Rooms" });
    await expect(rooms.locator(".ch-room").first()).toContainText("BSCPE - 4");
    await expect(rooms.locator(".ch-room", { hasText: "Kristine Joy Montebon" })).toContainText("232129006");
    // Each row has a face (a generated planet seeded from the room).
    await expect(rooms.locator(".ch-room").first().locator(".avatar")).toBeVisible();
    // The room being read has nothing "new": opening it marked it read (wide opens the first by itself).
    if (wide(test.info().project.name)) {
      await expect(rooms.locator('.ch-room[aria-current="true"] .ch-room-count')).toHaveCount(0);
    }`,
  ],
  [
    `  test("the instructor opens a private thread with any student", async ({ page }) => {
    await open(page);`,
    `  test("the instructor opens a private thread with any student", async ({ page }) => {
    await open(page, "", "list");`,
  ],
  [`await expect(page.locator(".ch-room-head .ch-room-sub")).toContainText("private thread");`, `await expect(page.locator(".ch-room-head .ch-room-about")).toContainText("private thread");`],
  [
    `  test("Attachments: storage used of 1 GB, oldest first, and prune needs something to prune", async ({ page }) => {
    await open(page);`,
    `  test("Attachments: storage used of 1 GB, oldest first, and prune needs something to prune", async ({ page }) => {
    await open(page, "", "list");`,
  ],
  // the captures
  [
    `  test("capture: current, current-380 and the attachments view, then opened", async ({ page }, info) => {
    await open(page);
    await page.waitForTimeout(300);
    const s = wide(info.project.name) ? "" : "-380";
    await page.screenshot({ path: \`design/templates/console/chat/current\${s}.png\` });
    await page.getByRole("tab", { name: "Attachments" }).click();`,
    `  test("capture: current, current-380, the rooms and the attachments view, then opened", async ({ page }, info) => {
    await open(page);
    await page.waitForTimeout(300);
    const s = wide(info.project.name) ? "" : "-380";
    await page.screenshot({ path: \`design/templates/console/chat/current\${s}.png\` });
    await toList(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: \`design/templates/console/chat/current-rooms\${s}.png\` });
    await page.getByRole("tab", { name: "Attachments" }).click();`,
  ],
]);

patch("design/specs/console-profile.spec.ts", [
  [
    `    expect(await page.locator(".ch-msg .ch-msg-head .avatar").count()).toBe(msgs);`,
    `    expect(msgs).toBeGreaterThan(0);
    // A face at the start of each run of someone else's messages, none on your own.
    expect(await page.locator(".ch-msg-face .avatar").count()).toBe(await page.locator(".ch-msg:not(.is-mine):not(.is-grouped)").count());
    expect(await page.locator(".ch-msg-face .avatar").count()).toBeGreaterThan(0);`,
  ],
]);
console.log("ok");
