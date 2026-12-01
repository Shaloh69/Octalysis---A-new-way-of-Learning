import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  let s = readFileSync(f, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(f + " missing: " + a.slice(0, 70));
    s = s.replace(a, b);
  }
  writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
}

patch("apps/console/src/index.css", [
  ["  .shell-foot > [data-radix-collection-item], .shell-foot > button.shell-account { flex: 1 1 0; min-width: 0; width: auto; }\n", "  .shell-foot > button.shell-account { flex: 1 1 0; min-width: 0; width: auto; }\n"],
]);

patch("apps/console/src/lib/api.ts", [
  [
    "export const profileAvatarRemove = () => request<Profile>(\"/api/v1/profile/avatar\", { method: \"DELETE\" });",
    "export const profileAvatarRemove = () => request<Profile>(\"/api/v1/profile/avatar\", { method: \"DELETE\" });\n\n/** The first-run tour has been started for this account (set once, in the database). */\nexport const profileTourSeen = () => request<Profile>(\"/api/v1/profile/tour\", { method: \"POST\" });",
  ],
]);

patch("apps/console/src/components/AppShell.tsx", [
  [
    'import { clearProfile, useProfile } from "@/lib/profile";',
    'import { clearProfile, setProfile, useProfile } from "@/lib/profile";\nimport { profileTourSeen } from "@/lib/api";\nimport { Tour } from "@/components/Tour";',
  ],
  [
    "MessagesSquare, UserCog, History, Library, CircleUser,\n} from",
    "MessagesSquare, UserCog, History, Library, CircleUser, HelpCircle,\n} from",
  ],
  // the shell's state, and the auto-start
  [
    "  const [navOpen, setNavOpen] = useState(false);\n  const menuButton = useRef<HTMLButtonElement>(null);\n  const { pathname, key } = useLocation();\n",
    `  const [navOpen, setNavOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const { pathname, key } = useLocation();
  const { profile } = useProfile();
  const [touring, setTouring] = useState(false);
`,
  ],
  [
    "  useEffect(() => {\n    if (!navOpen) return;\n    const onKey",
    `  /**
   * The tour. At 380 the nav is a sheet, so it is opened for the tour (the targets are in
   * it) and closed when the tour ends. Narrower than lg is the only time that matters.
   */
  const narrow = () => !window.matchMedia("(min-width: 1024px)").matches;
  const startTour = useCallback(() => {
    if (narrow()) setNavOpen(true);
    setTouring(true);
  }, []);
  const endTour = useCallback(() => {
    setTouring(false);
    if (narrow()) setNavOpen(false);
  }, []);

  // First ever visit: start it by itself, once per account (\`profiles.tour_seen_at\`).
  // Remembered when it STARTS, so a reload mid-tour does not loop it. Only a profile that
  // loaded and says "not yet" starts it. An automated browser is not a teacher: it is not
  // given the tour (the shield would block every other spec) unless \`octa:tour:force\` is set.
  const unseen = profile !== null && profile.tourSeenAt === null;
  useEffect(() => {
    if (!unseen) return;
    const t = window.setTimeout(() => {
      try {
        if (navigator.webdriver === true && localStorage.getItem("octa:tour:force") !== "1") return;
      } catch {
        // no storage: the guard cannot be read; a teacher's browser has it
      }
      void profileTourSeen().then(setProfile).catch(() => undefined);
      startTour();
    }, 900);
    return () => window.clearTimeout(t);
  }, [unseen, startTour]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey`,
  ],
  // the bar's ?
  [
    '        <span className="font-display text-base text-ink">{pageName(pathname)}</span>\n      </header>',
    `        <span className="font-display text-base text-ink">{pageName(pathname)}</span>
        <button type="button" className="shell-help" aria-label="Take the tour of the console" data-tour="help" onClick={startTour}>
          ?
        </button>
      </header>`,
  ],
  // the groups and the teachers link
  [
    '            <div key={g.id} className="shell-group">',
    '            <div key={g.id} className="shell-group" data-tour={`nav-${g.id}`}>',
  ],
  [
    "                  <li key={to}>\n                    <NavLink\n                      to={to}\n                      title={hint}",
    "                  <li key={to} data-tour={to === \"/teachers\" ? \"nav-teachers\" : undefined}>\n                    <NavLink\n                      to={to}\n                      title={hint}",
  ],
  [
    "        <AccountMenu identity={identity} onSignOut={onSignOut} />\n      </aside>",
    "        <AccountMenu identity={identity} onSignOut={onSignOut} onTour={startTour} />\n      </aside>",
  ],
  [
    "      {/* The toaster is NOT here:",
    "      {touring && <Tour admin={identity.role === \"admin\"} onClose={endTour} />}\n\n      {/* The toaster is NOT here:",
  ],
  // the account menu
  [
    "function AccountMenu({ identity, onSignOut }: { identity: Identity; onSignOut: () => void }) {",
    "function AccountMenu({ identity, onSignOut, onTour }: { identity: Identity; onSignOut: () => void; onTour: () => void }) {",
  ],
  [
    '            className="shell-account"\n            aria-label=',
    '            className="shell-account"\n            data-tour="account"\n            aria-label=',
  ],
  [
    "        </DropdownMenuContent>\n      </DropdownMenu>\n    </div>\n  );\n}",
    `        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button" className="shell-help" aria-label="Take the tour of the console" data-tour="help" onClick={onTour}>
        ?
      </button>
    </div>
  );
}`,
  ],
]);
console.log("ok");
