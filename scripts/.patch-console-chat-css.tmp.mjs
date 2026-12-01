import { readFileSync, writeFileSync } from "node:fs";

const f = "apps/console/src/index.css";
let s = readFileSync(f, "utf8");
const crlf = s.includes("\r\n");
if (crlf) s = s.replace(/\r\n/g, "\n");

function between(startMarker, endMarker, replacement) {
  const a = s.indexOf(startMarker);
  if (a < 0) throw new Error("start missing: " + startMarker.slice(0, 60));
  const b = s.indexOf(endMarker, a);
  if (b < 0) throw new Error("end missing: " + endMarker.slice(0, 60));
  s = s.slice(0, a) + replacement + s.slice(b);
}

// the room rows: a face, a name and a line, and when
between(
  "  .ch-room {\n    display: grid;",
  "  .ch-room:hover { background: var(--surface-2); }",
  `  .ch-room {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 44px;
    padding: var(--space-2);
    text-align: left;
    border: var(--border-hair) solid transparent;
    border-radius: var(--radius-md);
    color: var(--ink);
    transition: background-color var(--dur-fast) var(--ease-out);
  }
  .ch-room-text { display: grid; gap: 2px; min-width: 0; }
  .ch-room-when { align-self: start; font-size: var(--text-xs); color: var(--ink-muted); white-space: nowrap; }
`,
);

// the room's slim header
between(
  "  .ch-room-head { padding:",
  "  .ch-room-title {",
  `  .ch-room-head { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-4); border-bottom: var(--border-hair) solid var(--line); }
  .ch-room-about { font-size: var(--text-xs); color: var(--ink-muted); }
  .ch-back {
    display: inline-grid; place-items: center; flex: none; width: 2.5rem; height: 2.5rem; margin-left: calc(var(--space-2) * -1);
    color: var(--ink); background: none; border: 0; border-radius: var(--radius-full); cursor: pointer;
  }
  .ch-back:hover { background: var(--surface-2); }
  .ch-back:focus-visible { outline: var(--border-thick) solid var(--accent); outline-offset: 2px; }
`,
);

// messages are bubbles; a run of one speaker is drawn as one
between(
  "  .ch-msgs { display: grid;",
  "  .ch-file { display: grid;",
  `  .ch-msgs { display: grid; gap: var(--space-1); margin: 0; padding: 0; list-style: none; }
  .ch-msg {
    display: grid;
    grid-template-columns: 1.5rem minmax(0, 1fr);
    align-items: end;
    gap: var(--space-2);
    margin-top: var(--space-2);
    animation: octa-rise-in var(--dur-fast) var(--ease-out);
  }
  .ch-msg.is-grouped { margin-top: 0; }
  .ch-msg-face { display: grid; align-self: end; }
  .ch-bubble {
    display: grid;
    gap: var(--space-1);
    justify-self: start;
    max-width: min(100%, 34rem);
    min-width: 0;
    padding: var(--space-2) var(--space-3);
    background: var(--surface-2);
    border-radius: var(--radius-lg);
    border-end-start-radius: var(--radius-sm);
  }
  .ch-msg.is-grouped .ch-bubble { border-start-start-radius: var(--radius-sm); }
  /* Your own: on the right, in the accent (the one place the accent marks: yours). */
  .ch-msg.is-mine { grid-template-columns: minmax(0, 1fr); justify-items: end; }
  .ch-msg.is-mine .ch-msg-face { display: none; }
  .ch-msg.is-mine .ch-bubble { justify-self: end; background: var(--accent-muted); border-end-start-radius: var(--radius-lg); border-end-end-radius: var(--radius-sm); }
  /* Mentions you: said in words too ("Mentions you"), never colour alone. */
  .ch-msg.is-for-me .ch-bubble { background: var(--info-bg); }
  .ch-msg-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-2); }
  .ch-msg-head:empty { display: none; }
  .ch-author { font-weight: 600; font-size: var(--text-sm); }
  .ch-time { justify-self: end; font-size: var(--text-xs); color: var(--ink-muted); }
  .ch-body { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--text-sm); }
  .ch-at { font-weight: 700; }
  .ch-gone { margin: 0; font-size: var(--text-sm); font-style: italic; color: var(--ink-muted); }
  /* The staff's tools sit under the bubble, quiet until wanted. */
  .ch-tools { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--space-1); }
  .ch-msg:not(.is-mine) .ch-tools { grid-column: 2; justify-content: flex-start; }
`,
);

// the composer: the field, with Attach and Send beside it
between(
  "  .ch-compose { display: grid;",
  "  .ch-mentions {",
  `  .ch-compose { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); border-top: var(--border-hair) solid var(--line); }
  .ch-compose-row { display: flex; align-items: flex-end; gap: var(--space-2); }
  .ch-compose-field { position: relative; flex: 1 1 0; min-width: 0; }
  .ch-text { min-height: var(--control-h-md); max-height: 12rem; resize: none; border-radius: var(--radius-lg); }
  .ch-send { flex: none; border-radius: var(--radius-full); }
`,
);
between("  .ch-actions { display: flex;", "  .ch-hint {", "");
s = s.replace(
  "  .ch-hint { flex: 1 1 14rem; margin-right: auto; font-size: var(--text-xs); color: var(--ink-muted); }",
  "  .ch-hint { font-size: var(--text-xs); color: var(--ink-muted); }",
);
s = s.replace(
  "  .ch-attach {\n    display: inline-flex; align-items: center; min-height: var(--control-h-md); padding: 0 var(--space-4);",
  "  .ch-attach {\n    display: inline-flex; flex: none; align-items: center; min-height: var(--control-h-md); padding: 0 var(--space-3);",
);

// two screens below 52rem: the room fills the page, and the page's own header steps aside
between(
  "  .ch-reserve { min-height: 24rem; }",
  "  .ch-grid { display: grid;",
  `  .ch-reserve { min-height: 24rem; }
  /* Below 52rem the page is two screens (the rooms, then one room), Messenger's shape. In a
     room the page's title, sentence and tabs make way: only the room's slim header remains. */
  @container (max-width: 51.99rem) {
    .ch-head[data-thread] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .ch-grid[data-screen="room"] .ch-log { height: clamp(14rem, calc(100dvh - 16rem), 60rem); }
    .ch-grid[data-screen="room"] .ch-room-panel { border-radius: var(--radius-lg); }
  }

`,
);

writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("ok");
