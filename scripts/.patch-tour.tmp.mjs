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

const tourFile = `  // The first-run tour (9 Oct 2026; db/addendum-tour.sql): remembered per account, in the database.
  "db/addendum-tour.sql",
];`;
for (const f of ["scripts/db-push-supabase.mjs", "scripts/db-reset.mjs"]) {
  patch(f, [['  "db/addendum-graded-moons.sql",\n];', '  "db/addendum-graded-moons.sql",\n' + tourFile]]);
}

patch("packages/contracts/src/index.ts", [
  [
    "  hasPicture: z.boolean(),",
    "  hasPicture: z.boolean(),\n  /** When the first-run tour was first started for this account; null = not yet (db/addendum-tour.sql). */\n  tourSeenAt: z.string().nullable(),",
  ],
]);

patch("services/api/src/routes/profile.ts", [
  [
    "p.avatar_path is not null as has_picture, p.avatar_removed_at,",
    "p.avatar_path is not null as has_picture, p.avatar_removed_at, p.tour_seen_at,",
  ],
  [
    "      hasPicture: r.has_picture === true,\n",
    "      hasPicture: r.has_picture === true,\n      tourSeenAt: r.tour_seen_at ? new Date(r.tour_seen_at as Date).toISOString() : null,\n",
  ],
  [
    "  /* POST /api/v1/profile/avatar/upload",
    `  /*
   * POST /api/v1/profile/tour: the first-run tour has been started for the caller.
   * Set once and never moved (db/addendum-tour.sql); the flag is the CALLER'S own, so
   * the route takes no body and no id. A convenience, never a grade.
   */
  app.post("/api/v1/profile/tour", async (req): Promise<Profile> => {
    const id = await identityFrom(req, env);
    await app.db.query(
      \`update profiles set tour_seen_at = coalesce(tour_seen_at, now()) where id = $1 and deleted_at is null\`,
      [id.userId],
    );
    return loadProfile(id.userId);
  });

  /* POST /api/v1/profile/avatar/upload`,
  ],
]);
console.log("ok");
