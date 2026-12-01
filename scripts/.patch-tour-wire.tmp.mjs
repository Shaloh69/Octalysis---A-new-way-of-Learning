// scratch: the ? button, data-tour markers and the first-run auto-start in the star shell (CRLF-aware).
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

patch("apps/web/src/shell/StarShell.tsx", [
  [`import { Avatar } from "../components/Avatar";`, `import { Avatar } from "../components/Avatar";\nimport { Tour } from "./Tour";`],
  [
    `const TABS = [
  { to: "/app", label: "Map", short: "Map", end: true },
  { to: "/app/stages", label: "Stages", short: "Stages", end: false },
  { to: "/app/progress", label: "Progress", short: "Progress", end: false },
  { to: "/app/work", label: "Your work", short: "Work", end: false },
  { to: "/app/chat", label: "Chat", short: "Chat", end: false },
  { to: "/app/settings", label: "Settings", short: "Settings", end: false },
] as const;`,
    `const TABS = [
  { to: "/app", label: "Map", short: "Map", end: true, tour: "map" },
  { to: "/app/stages", label: "Stages", short: "Stages", end: false, tour: "stages" },
  { to: "/app/progress", label: "Progress", short: "Progress", end: false, tour: "progress" },
  { to: "/app/work", label: "Your work", short: "Work", end: false, tour: "work" },
  { to: "/app/chat", label: "Chat", short: "Chat", end: false, tour: "chat" },
  { to: "/app/settings", label: "Settings", short: "Settings", end: false, tour: "settings" },
] as const;

/**
 * The tour runs by itself ONCE per student, on their first visit to the map, and
 * the ? brings it back. "Once" is remembered per account in this browser (a
 * convenience, never a grade): a student who signs in on a second device sees it
 * there too, and one who clears site data sees it again, which does no harm.
 */
const tourKey = (userId: string) => \`octa:tour:v1:\${userId}\`;`,
  ],
  [`  const { profile } = useProfile();`, `  const { profile } = useProfile();\n  const [touring, setTouring] = useState(false);`],
  [
    `  // A route change closes the report dialog rather than carrying it along.
  useEffect(() => setReporting(false), [pathname]);`,
    `  // A route change closes the report dialog rather than carrying it along.
  useEffect(() => setReporting(false), [pathname]);

  // First ever visit to the map: start the tour, and remember that it has been shown.
  // The key is written when it STARTS (not when it is finished), so a reload mid-tour
  // does not loop it, and only inside the timer, so React's double effect cannot eat it.
  const userId = profile?.id ?? null;
  useEffect(() => {
    if (!userId || pathname !== "/app") return;
    const t = window.setTimeout(() => {
      try {
        if (localStorage.getItem(tourKey(userId))) return;
        localStorage.setItem(tourKey(userId), new Date().toISOString());
      } catch {
        return; // no storage: it cannot be remembered, so it is not forced on anyone
      }
      setTouring(true);
    }, 900);
    return () => window.clearTimeout(t);
  }, [userId, pathname]);`,
  ],
  [
    `          <NavLink
            className={({ isActive }) => \`star-me\${isActive ? " active" : ""}\`}
            to="/app/profile"
            aria-label="Your profile"
            data-me=""
          >`,
    `          <NavLink
            className={({ isActive }) => \`star-me\${isActive ? " active" : ""}\`}
            to="/app/profile"
            aria-label="Your profile"
            data-me=""
            data-tour="profile"
          >`,
  ],
  [
    `          <NavLink className="star-news" to="/app/changelog">
            What&apos;s new
          </NavLink>`,
    `          <button type="button" className="star-help" aria-label="Take the tour of the app" data-tour="help" onClick={() => setTouring(true)}>
            ?
          </button>
          <NavLink className="star-news" to="/app/changelog">
            What&apos;s new
          </NavLink>`,
  ],
  [
    `                  className="star-tab"
                  aria-label={`,
    `                  className="star-tab"
                  data-tour={t.tour}
                  aria-label={`,
  ],
  [`        {signedIn && <SusSurvey />}`, `        {signedIn && <SusSurvey />}\n        {touring && <Tour onClose={() => setTouring(false)} />}`],
]);

patch("apps/web/src/main.tsx", [[`import "./styles/profile.css";`, `import "./styles/profile.css";\nimport "./styles/tour.css";`]]);
console.log("ok");
