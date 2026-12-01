// scratch: the student chat, Messenger-shaped (8 Oct 2026). Markup and view state only; no chat logic changes.
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  const raw = readFileSync(f, "utf8");
  const crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${f}: expected 1, got ${n}: ${a.slice(0, 80)}`);
    s = s.replace(a, () => b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

patch("apps/web/src/pages/ChatPage.tsx", [
  // ---- helpers
  [
    `const mb = (n: number) =>`,
    `/** A phone is where the chat is two screens (the rooms, then one room), as Messenger is. */
function usePhone(): boolean {
  const q = "(max-width: 899px)";
  const [p, setP] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setP(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return p;
}

/** A room's face: a generated planet seeded from its id (cosmetic, like every avatar's seed). */
function roomFace(id: string): AvatarData {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { url: null, hue: h % 360, variant: (h >>> 9) % 4, removable: false };
}

/** Same author, close in time, nothing deleted between: a run, drawn as one speaker. */
function continues(prev: ChatMessage | undefined, m: ChatMessage): boolean {
  return (
    !!prev &&
    !prev.deleted &&
    !m.deleted &&
    prev.author.id === m.author.id &&
    new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000
  );
}

const mb = (n: number) =>`,
  ],
  [`import type { ChatPerson } from "@octa/contracts";`, `import type { Avatar as AvatarData, ChatPerson } from "@octa/contracts";`],

  // ---- a message is a bubble
  [
    `  members,
  onDelete,
}: {
  m: ChatMessage;
  me: ChatPerson;`,
    `  members,
  grouped,
  onDelete,
}: {
  m: ChatMessage;
  me: ChatPerson;
  grouped: boolean;`,
  ],
  [
    "className={`chat-msg${m.mine ? \" is-mine\" : \"\"}${mentionsMe ? \" is-for-me\" : \"\"}${m.deleted ? \" is-deleted\" : \"\"}`}",
    "className={`chat-msg${m.mine ? \" is-mine\" : \"\"}${mentionsMe ? \" is-for-me\" : \"\"}${m.deleted ? \" is-deleted\" : \"\"}${grouped ? \" is-grouped\" : \"\"}`}",
  ],
  [
    `      <div className="chat-msg-head">
        <Avatar avatar={m.author.avatar} size="sm" />
        <span className="chat-msg-author">{m.mine ? "You" : m.author.name}</span>
        {m.author.staff && <span className="chat-badge">Instructor</span>}
        {mentionsMe && <span className="chat-badge chat-badge-info">Mentions you</span>}
        <time className="chat-msg-time mono" dateTime={m.createdAt}>
          {when(m.createdAt)}
        </time>
      </div>
      {m.deleted ? (
        <p className="chat-msg-gone">Message deleted.</p>
      ) : (
        <>
          {m.body && (
            <p className="chat-msg-body">
              <Body text={m.body} mentioned={mentioned} />
            </p>
          )}
          <Attachment m={m} />
        </>
      )}
      {m.mine && !m.deleted && (`,
    `      <span className="chat-msg-face" aria-hidden="true">
        {!m.mine && !grouped && <Avatar avatar={m.author.avatar} size="sm" />}
      </span>
      <div className="chat-bubble">
        {/* The author is always in the text (a screen reader hears whose it is); it is
            drawn only at the start of a run, and never for your own. */}
        <div className="chat-msg-head">
          <span className={\`chat-msg-author\${m.mine || grouped ? " sr-only" : ""}\`}>{m.mine ? "You" : m.author.name}</span>
          {!grouped && m.author.staff && <span className="chat-badge">Instructor</span>}
          {mentionsMe && <span className="chat-badge chat-badge-info">Mentions you</span>}
        </div>
        {m.deleted ? (
          <p className="chat-msg-gone">Message deleted.</p>
        ) : (
          <>
            {m.body && (
              <p className="chat-msg-body">
                <Body text={m.body} mentioned={mentioned} />
              </p>
            )}
            <Attachment m={m} />
          </>
        )}
        <time className="chat-msg-time mono" dateTime={m.createdAt}>
          {when(m.createdAt)}
        </time>
      </div>
      {m.mine && !m.deleted && (`,
  ],

  // ---- the view
  [
    `  const asked = params.get("room");
  const roomId = rooms.find((r) => r.id === asked)?.id ?? rooms[0]?.id ?? null;`,
    `  const phone = usePhone();
  const asked = params.get("room");
  const picked = rooms.find((r) => r.id === asked)?.id ?? null;
  // A desktop shows the first room until another is picked; a phone shows the list of
  // rooms until one is, and reads (marks as read) nothing from a screen it is not on.
  const roomId = picked ?? (phone ? null : (rooms[0]?.id ?? null));
  const view: "list" | "thread" = phone && !picked ? "list" : "thread";`,
  ],
  [
    `    <section className="chat" aria-labelledby="chat-title" data-chat="">
      <header className="chat-head">
        <h1 id="chat-title" className="chat-title">
          Chat
        </h1>
        <p className="chat-sub">Your section&apos;s room, and a private line to your instructor.</p>
      </header>`,
    `    <section className="chat" aria-labelledby="chat-title" data-chat="" data-view={view}>
      <header className={\`chat-head\${view === "thread" && phone ? " sr-only" : ""}\`}>
        <h1 id="chat-title" className="chat-title">
          Chat
        </h1>
        <p className="chat-sub">Your section&apos;s room, and a private line to your instructor.</p>
      </header>`,
  ],
  [
    `                    onClick={() => setParams(r.id === rooms[0]?.id ? {} : { room: r.id }, { replace: true })}
                  >
                    <span className={\`chat-room-name\${r.kind === "section" ? " mono" : ""}\`}>{r.title}</span>
                    <span className="chat-room-sub">{r.subtitle}</span>
                    {r.unread > 0 && (
                      <span className="chat-room-count">
                        <span className="mono">{r.unread}</span> new
                        {r.mentions > 0 && (
                          <>
                            {" · "}
                            <span className="mono">{r.mentions}</span> for you
                          </>
                        )}
                      </span>
                    )}
                  </button>`,
    `                    // A phone pushes a history entry, so its Back returns to the rooms.
                    onClick={() => setParams({ room: r.id }, { replace: !phone })}
                  >
                    <Avatar avatar={roomFace(r.id)} size="lg" />
                    <span className="chat-room-text">
                      <span className={\`chat-room-name\${r.kind === "section" ? " mono" : ""}\`}>{r.title}</span>
                      <span className="chat-room-sub">{r.subtitle}</span>
                      {r.unread > 0 && (
                        <span className="chat-room-count">
                          <span className="mono">{r.unread}</span> new
                          {r.mentions > 0 && (
                            <>
                              {" · "}
                              <span className="mono">{r.mentions}</span> for you
                            </>
                          )}
                        </span>
                      )}
                    </span>
                    {r.lastAt && (
                      <time className="chat-room-when mono" dateTime={r.lastAt}>
                        {when(r.lastAt)}
                      </time>
                    )}
                  </button>`,
  ],
  [
    `            <h2 id="chat-room-title" className={\`hud-caption chat-room-title\${room?.kind === "section" ? " mono" : ""}\`}>
              {room?.title ?? "Room"}
            </h2>
            <p className="chat-room-about">{room?.subtitle}</p>`,
    `            <header className="chat-room-head">
              <button type="button" className="chat-back" aria-label="Back to rooms" onClick={() => setParams({})}>
                <span aria-hidden="true">←</span>
              </button>
              <Avatar avatar={roomFace(room?.id ?? "room")} size="md" />
              <div className="chat-room-heading">
                <h2 id="chat-room-title" className={\`chat-room-title\${room?.kind === "section" ? " mono" : ""}\`}>
                  {room?.title ?? "Room"}
                </h2>
                <p className="chat-room-about">{room?.subtitle}</p>
              </div>
            </header>`,
  ],
  [
    `                      {messages.map((m) => (
                        <Message
                          key={m.id}
                          m={m}`,
    `                      {messages.map((m, i) => (
                        <Message
                          key={m.id}
                          m={m}
                          grouped={continues(messages[i - 1], m)}`,
  ],
]);
console.log("ChatPage ok");

// the shell tells its CSS which chat screen is up (hide the chrome on a phone's thread)
patch("apps/web/src/shell/StarShell.tsx", [
  [`import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";`, `import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";`],
  [`  const nav = useNavigate();\n  const online = useOnline();`, `  const nav = useNavigate();\n  const [query] = useSearchParams();\n  const online = useOnline();`],
  [
    "      <div className={`star-shell${isMap ? \" is-map\" : \"\"}`} data-shell>",
    "      <div\n        className={`star-shell${isMap ? \" is-map\" : \"\"}${pathname === \"/app/chat\" ? \" is-chat\" : \"\"}${pathname === \"/app/chat\" && query.get(\"room\") ? \" is-chat-thread\" : \"\"}`}\n        data-shell\n      >",
  ],
]);
console.log("StarShell ok");
