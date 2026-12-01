// scratch: a face beside a name in the student chat, and Settings' link to the profile.
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${f}: expected 1, got ${n}: ${a.slice(0, 70)}`);
    s = s.replace(a, () => b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

patch("apps/web/src/pages/ChatPage.tsx", [
  [`import { useChatLive } from "../lib/chat-live";`, `import { useChatLive } from "../lib/chat-live";\nimport { Avatar } from "../components/Avatar";`],
  [
    `      <div className="chat-msg-head">
        <span className="chat-msg-author">`,
    `      <div className="chat-msg-head">
        <Avatar avatar={m.author.avatar} size="sm" />
        <span className="chat-msg-author">`,
  ],
  [
    `                {p.name}
                {p.staff && <span className="chat-badge">Instructor</span>}
              </li>`,
    `                <Avatar avatar={p.avatar} size="sm" />
                <span className="chat-face">{p.name}</span>
                {p.staff && <span className="chat-badge">Instructor</span>}
              </li>`,
  ],
]);

patch("apps/web/src/styles/chat.css", [
  [`.chat-msg-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-2); }`, `.chat-msg-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-2); }`],
]);

patch("apps/web/src/pages/SettingsPage.tsx", [
  [`import { useEffect, useState } from "react";`, `import { useEffect, useState } from "react";\nimport { Link } from "react-router-dom";`],
  [
    `      <div className="set-grid">
        <section className="hud-panel set-panel set-accent" aria-labelledby="set-accent-title">`,
    `      <div className="set-grid">
        <section className="hud-panel set-panel" aria-labelledby="set-profile-title">
          <h2 id="set-profile-title" className="hud-caption">
            Profile
          </h2>
          <div className="set-body">
            <p className="set-note">Your picture, name, student number and classes: what your class and your teachers see.</p>
            <Link className="hud-button" to="/app/profile" data-profile-link="">
              Open your profile
            </Link>
          </div>
        </section>

        <section className="hud-panel set-panel set-accent" aria-labelledby="set-accent-title">`,
  ],
]);
console.log("ok");
