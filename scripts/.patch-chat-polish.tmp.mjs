import { readFileSync, writeFileSync } from "node:fs";

function load(f) {
  let s = readFileSync(f, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  return { s, crlf };
}
function save(f, s, crlf) {
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

/* ---- the page ---- */
{
  const f = "apps/console/src/pages/ChatPage.tsx";
  let { s, crlf } = load(f);
  const rep = (a, b) => {
    if (!s.includes(a)) throw new Error("missing: " + a.slice(0, 70));
    s = s.replace(a, b);
  };

  // tools move into the bubble's foot, beside the time
  const a = s.indexOf('                          <time className="ch-time num" dateTime={m.createdAt}>{when(m.createdAt)}</time>\n                        </div>\n                        {!m.deleted && (\n                          <div className="ch-tools">');
  if (a < 0) throw new Error("tools block start not found");
  const endMarker = "                          </div>\n                        )}\n                      </li>";
  const b = s.indexOf(endMarker, a);
  if (b < 0) throw new Error("tools block end not found");
  const toolsStart = s.indexOf('<div className="ch-tools">', a);
  const toolsInner = s.slice(toolsStart + '<div className="ch-tools">'.length, b); // up to the closing of ch-tools div
  const reindent = (t) => t.replace(/\n {2}/g, "\n"); // one level out
  const rebuilt =
    '                          <div className="ch-bubble-foot">\n' +
    "                            {!m.deleted && (\n" +
    '                              <div className="ch-tools">' +
    reindent(toolsInner) +
    "                              </div>\n" +
    "                            )}\n" +
    '                            <time className="ch-time num" dateTime={m.createdAt}>{when(m.createdAt)}</time>\n' +
    "                          </div>\n" +
    "                        </div>\n" +
    "                      </li>";
  s = s.slice(0, a) + rebuilt + s.slice(b + endMarker.length);

  // a smaller face in the rail, and the hint carries the long placeholder's words
  rep('<Avatar avatar={roomFace(r.id)} size="lg" />', '<Avatar avatar={roomFace(r.id)} size="md" />');
  rep(
    '            placeholder={thread.room.kind === "direct" ? `Message ${thread.room.title}. Only the two of you read this.` : `Message ${thread.room.title}. Type @ to mention someone.`}',
    "            placeholder={`Message ${thread.room.title}`}",
  );
  rep(
    "        Enter sends, Shift+Enter starts a new line.{!attachments && \" Attachments are not available on this server.\"}",
    "        {thread.room.kind === \"direct\" ? \"Only you and this student read this. \" : \"Type @ to mention someone. \"}\n        Enter sends, Shift+Enter starts a new line.{!attachments && \" Attachments are not available on this server.\"}",
  );
  // the field grows with what is typed (up to 12rem), like Messenger's
  rep(
    "  const roomId = thread.room.id;\n\n  useEffect(() => {\n    setText(\"\");",
    "  const roomId = thread.room.id;\n\n  // The field grows with what is typed, up to its max-height, then scrolls.\n  useLayoutEffect(() => {\n    const el = area.current;\n    if (!el) return;\n    el.style.height = \"auto\";\n    el.style.height = `${el.scrollHeight}px`;\n  }, [text, roomId]);\n\n  useEffect(() => {\n    setText(\"\");",
  );
  save(f, s, crlf);
}

/* ---- the css ---- */
{
  const f = "apps/console/src/index.css";
  let { s, crlf } = load(f);
  const rep = (a, b) => {
    if (!s.includes(a)) throw new Error("missing: " + a.slice(0, 70));
    s = s.replace(a, b);
  };
  rep(
    "  /* The staff's tools sit under the bubble, quiet until wanted. */\n  .ch-tools { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--space-1); }\n  .ch-msg:not(.is-mine) .ch-tools { grid-column: 2; justify-content: flex-start; }\n",
    "  /* The staff's tools sit in the bubble's foot, beside the time: one row, not two. */\n  .ch-bubble-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 var(--space-3); }\n  .ch-bubble-foot > .ch-time { margin-left: auto; }\n  .ch-tools { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); }\n  .ch-tools > button { min-height: 1.75rem; padding: 0 var(--space-2); }\n",
  );
  rep(
    "  @container (min-width: 52rem) { .ch-grid { grid-template-columns: 15rem minmax(0, 1fr); } }",
    "  @container (min-width: 52rem) { .ch-grid { grid-template-columns: 17rem minmax(0, 1fr); } }",
  );
  save(f, s, crlf);
}
console.log("ok");
