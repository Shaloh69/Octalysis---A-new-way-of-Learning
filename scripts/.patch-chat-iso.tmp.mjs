import { readFileSync, writeFileSync } from "node:fs";
const f = "design/specs/console-chat.spec.ts";
let s = readFileSync(f, "utf8");
const crlf = s.includes("\r\n"); if (crlf) s = s.replace(/\r\n/g, "\n");
const a = s.indexOf('  test("opening the rooms reads nothing');
const b = s.indexOf('  test("messages are bubbles');
if (a < 0 || b < 0) throw new Error("nf");
const neu = `  test("opening the rooms reads nothing: only opening a room marks it read", async ({ page, request }, info) => {
    test.skip(wide(info.project.name), "wide opens the first room by itself");
    // A private thread of its own, so other specs opening the section's room cannot mark it read.
    const staff = { authorization: \`Bearer \${STAFF}\` };
    const opened = await request.post(\`\${API}/api/v1/chat/threads\`, { headers: staff, data: { userId: S004_ID } });
    const thread = ((await opened.json()) as { id: string }).id;
    const said = await request.post(\`\${API}/api/v1/chat/rooms/\${thread}/messages\`, {
      headers: { authorization: \`Bearer \${S004}\` }, data: { body: \`Unread check \${Date.now()}\`, mentions: [] },
    });
    expect(said.status()).toBe(201);
    const unread = async () =>
      ((await (await request.get(\`\${API}/api/v1/chat/rooms\`, { headers: staff })).json()) as { rooms: Array<{ id: string; unread: number }> })
        .rooms.find((r) => r.id === thread)!.unread;
    const before = await unread();
    expect(before).toBeGreaterThan(0);
    await open(page, "", "list");
    await page.waitForTimeout(1500);
    expect(await unread(), "the list screen read the thread").toBe(before);
    await page.locator(".ch-room", { hasText: "Jocelyn" }).click();
    await page.locator(".ch-msgs").waitFor();
    await expect.poll(unread, { timeout: 8000 }).toBe(0);
  });

`;
s = s.slice(0, a) + neu + s.slice(b);
s = s.replace('import { API, S004, STAFF, seedChat, signIn } from "./_chat-fixture";', 'import { API, S004, S004_ID, STAFF, seedChat, signIn } from "./_chat-fixture";');
writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("ok");
