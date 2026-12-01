// scratch: repairs the teachers patch (imports, one identity read, the detail route) and the contract.
import { readFileSync, writeFileSync } from "node:fs";

function patch(f, pairs) {
  let s = readFileSync(f, "utf8");
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${f}: expected 1 match, got ${n} for: ${a.slice(0, 80)}`);
    s = s.replace(a, () => b);
  }
  writeFileSync(f, s);
}

patch("services/api/src/routes/teachers.ts", [
  [
    "  type Subject,\n  type TeacherClass,",
    "  type Avatar,\n  type Subject,\n  type TeacherClass,",
  ],
  [
    'import type { SupabaseAdmin } from "./auth.js";',
    'import type { SupabaseAdmin } from "./auth.js";\nimport type { BucketStorage } from "../chat/storage.js";\nimport { avatarsFor, generatedAvatar } from "../avatars.js";',
  ],
  [
    "    const viewer = (await identityFrom(req, env)).userId;\n    requireAdmin(await identityFrom(req, env));\n    const { staff, classes } = await loadAll(app.db);\n    const faces = await avatarsFor(app.db, profileStorage, viewer,",
    "    const me = await identityFrom(req, env);\n    requireAdmin(me);\n    const { staff, classes } = await loadAll(app.db);\n    const faces = await avatarsFor(app.db, profileStorage, me.userId,",
  ],
  [
    '    requireAdmin(await identityFrom(req, env));\n    const t = await findTeacher(app.db, req.params.key);\n    if (!t) throw errors.notFound("That teacher does not exist.");',
    '    const me = await identityFrom(req, env);\n    requireAdmin(me);\n    const t = await findTeacher(app.db, req.params.key);\n    if (!t) throw errors.notFound("That teacher does not exist.");\n    const faces = await avatarsFor(app.db, profileStorage, me.userId, t.user_id ? [t.user_id] : []);',
  ],
  ["      teacher: toTeacher(t, classes),\n      stats: {", "      teacher: toTeacher(t, classes, faces),\n      stats: {"],
]);

patch("packages/contracts/src/index.ts", [
  [
    "export const TeacherRow = z.object({\n  /** The user id once claimed;",
    "export const TeacherRow = z.object({\n  /** Their picture as the admin sees it, or the generated avatar (PROFILES, 8 Oct 2026). */\n  avatar: Avatar,\n  /** The user id once claimed;",
  ],
]);

// the server hands the profile bucket to both route files
patch("services/api/src/server.ts", [
  ["  registerConsoleRoutes(app, env);", "  registerConsoleRoutes(app, env, profileStorage);"],
  ["  registerTeacherRoutes(app, env, supabaseAdmin);", "  registerTeacherRoutes(app, env, supabaseAdmin, profileStorage);"],
]);
console.log("patched");
