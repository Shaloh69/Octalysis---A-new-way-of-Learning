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

patch("apps/console/CLAUDE.md", [
  [
    "A student with a paper open cannot read or post (the database enforces it). Reads through the API; Supabase Realtime says when, a 5 s poll locally |",
    "A student with a paper open cannot read or post (the database enforces it). Reads through the API; Supabase Realtime says when, a 5 s poll locally. **Remade 9 Oct 2026 in Messenger's shape** (`design/templates/console/chat/SPEC.md` \"As remade\"; template Chatscope's friends demo): below 52rem of the page it is two screens (the rooms, each a face, a name, a line and a time; then one room at `?room=<id>`, a history entry, with the page's own header gone and a slim header with a back arrow), above it both panes; messages are bubbles in runs of one speaker with faces; the staff's tools sit in the bubble's foot; Attach, the field and Send are one row, and the field grows. Opening the rooms reads nothing |",
  ],
  [
    "The theme and Sign out\nlive in the account menu at the foot;",
    "The theme, **Your profile** (9 Oct 2026) and Sign out\nlive in the account menu at the foot, with a **?** beside it that starts the **first-run tour** (`components/Tour.tsx`, `design/templates/console/tour/SPEC.md`, 9 Oct 2026: Driver.js's structure by hand, seven steps and eight for the admin, once per account in the database `profiles.tour_seen_at`, the nav sheet opened for it at 380);",
  ],
]);

patch("apps/web/CLAUDE.md", [
  [
    "/app/profile",
    "/app/profile",
  ],
]);

patch("design/templates/web/tutorial/SPEC.md", [
  [
    "**Once per student**, on their first visit to the map (`/app`), 0.9 s after the\nprofile loads. \"Once\" is `localStorage[\"octa:tour:v1:<user id>\"]`, written when\nthe tour **starts** (so a reload mid-tour does not loop it). It is a per-viewer\nconvenience, never a grade; a second device sees it again, which does no harm. If\nstorage is unavailable it is not forced on anyone.",
    "**Once per student**, on their first visit to the map (`/app`), 0.9 s after the\nprofile loads. **Since 9 Oct 2026 \"once\" is the ACCOUNT's, in the database**\n(`profiles.tour_seen_at`, `db/addendum-tour.sql`, instructor: \"yes, in the\ndatabase\"): `POST /api/v1/profile/tour` sets it when the tour **starts** (so a reload\nmid-tour does not loop it) and never moves it; a second device, or cleared site\ndata, does not show it again. A profile that failed to load starts nothing. It is a\nconvenience, never a grade. (Until then it was `localStorage`, per browser.)",
  ],
]);
console.log("ok");
