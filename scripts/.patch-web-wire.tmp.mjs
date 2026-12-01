// scratch: the top strip's avatar link (after Sign out, at the far right) and sign-out forgetting the profile.
// StarShell.tsx has CRLF line endings: match on LF, write back in the file's own.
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

patch("apps/web/src/shell/StarShell.tsx", [
  [`import { useChatLive } from "../lib/chat-live";`, `import { useChatLive } from "../lib/chat-live";\nimport { clearProfile, useProfile } from "../lib/profile";\nimport { Avatar } from "../components/Avatar";`],
  [`  const mentions = useChatMentions(pathname);`, `  const mentions = useChatMentions(pathname);\n  const { profile } = useProfile();`],
  [
    `            Sign out
          </button>
        </header>`,
    `            Sign out
          </button>
          {/* Your profile (8 Oct 2026): your own picture, or your system's planet, links to it. */}
          <NavLink
            className={({ isActive }) => \`star-me\${isActive ? " active" : ""}\`}
            to="/app/profile"
            aria-label="Your profile"
            data-me=""
          >
            <Avatar avatar={profile?.avatar} size="sm" />
            <span className="star-me-label" aria-hidden="true">
              Profile
            </span>
          </NavLink>
        </header>`,
  ],
  [`              await signOut();\n              nav("/login", { replace: true });`, `              await signOut();\n              clearProfile();\n              nav("/login", { replace: true });`],
]);
console.log("ok");
