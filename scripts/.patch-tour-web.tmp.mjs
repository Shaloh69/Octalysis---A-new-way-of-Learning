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

patch("apps/web/src/lib/api.ts", [
  [
    '  profileAvatarRemove: () => request<Profile>("/api/v1/profile/avatar", { method: "DELETE" }),',
    '  profileAvatarRemove: () => request<Profile>("/api/v1/profile/avatar", { method: "DELETE" }),\n  /** The first-run tour has been started for this account (set once, in the database). */\n  profileTourSeen: () => request<Profile>("/api/v1/profile/tour", { method: "POST" }),',
  ],
]);

patch("apps/web/src/shell/StarShell.tsx", [
  [
    `/**
 * The tour runs by itself ONCE per student, on their first visit to the map, and
 * the ? brings it back. "Once" is remembered per account in this browser (a
 * convenience, never a grade): a student who signs in on a second device sees it
 * there too, and one who clears site data sees it again, which does no harm.
 */
const tourKey = (userId: string) => \`octa:tour:v1:\${userId}\`;
`,
    `/**
 * The tour runs by itself ONCE per student, on their first visit to the map, and
 * the ? brings it back. "Once" is remembered per ACCOUNT, in the database
 * (\`profiles.tour_seen_at\`, instructor 9 Oct 2026): a second device, or cleared
 * site data, does not show it again. It is a convenience, never a grade.
 */
`,
  ],
  [
    `  const userId = profile?.id ?? null;
  useEffect(() => {
    if (!userId || pathname !== "/app") return;
    const t = window.setTimeout(() => {
      try {
        // An automated browser (Playwright, a screenshot job) is not a student, and the
        // tour's shield would block every script that visits the map. \`octa:tour:force\`
        // lets the tour's own spec exercise the real path.
        if (navigator.webdriver === true && localStorage.getItem("octa:tour:force") !== "1") return;
        if (localStorage.getItem(tourKey(userId))) return;
        localStorage.setItem(tourKey(userId), new Date().toISOString());
      } catch {
        return; // no storage: it cannot be remembered, so it is not forced on anyone
      }
      setTouring(true);
    }, 900);
    return () => window.clearTimeout(t);
  }, [userId, pathname]);`,
    `  const userId = profile?.id ?? null;
  // Only a profile that LOADED and says "not yet" starts it: no answer is no tour.
  const unseen = profile !== null && profile.tourSeenAt === null;
  useEffect(() => {
    if (!userId || !unseen || pathname !== "/app") return;
    const t = window.setTimeout(() => {
      try {
        // An automated browser (Playwright, a screenshot job) is not a student, and the
        // tour's shield would block every script that visits the map. \`octa:tour:force\`
        // lets the tour's own spec exercise the real path.
        if (navigator.webdriver === true && localStorage.getItem("octa:tour:force") !== "1") return;
      } catch {
        // no storage: the guard above cannot be read; a student's browser has it
      }
      // Remembered when it STARTS, not when it is finished: a reload mid-tour does not loop it.
      // A failed save only means it may show once more; it is never forced on anyone twice in a row.
      void api.profileTourSeen().then(setProfile).catch(() => undefined);
      setTouring(true);
    }, 900);
    return () => window.clearTimeout(t);
  }, [userId, unseen, pathname]);`,
  ],
]);
console.log("ok");
