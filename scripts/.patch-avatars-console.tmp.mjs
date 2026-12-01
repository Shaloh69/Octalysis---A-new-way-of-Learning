// scratch: threads the profile picture through the console's roster, a student's
// record and the teachers' routes. Each replacement must match exactly once.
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

patch("services/api/src/routes/console.ts", [
  [
    'import { AuditQuery, type SystemAudit } from "@octa/contracts";',
    'import { AuditQuery, type SystemAudit } from "@octa/contracts";\nimport type { BucketStorage } from "../chat/storage.js";\nimport { avatarsFor, generatedAvatar } from "../avatars.js";',
  ],
  [
    "export function registerConsoleRoutes(app: FastifyInstance, env: Env): void {",
    "export function registerConsoleRoutes(\n  app: FastifyInstance,\n  env: Env,\n  // The private profile-images bucket (PROFILES, 8 Oct 2026): pictures beside names.\n  profileStorage: BucketStorage | null = null,\n): void {",
  ],
  [
    '    const sections = await app.db.query("select id, code, term from sections order by code");\n\n    return reply.send({\n      students: rows.map((r) => ({',
    '    const sections = await app.db.query("select id, code, term from sections order by code");\n    const faces = await avatarsFor(\n      app.db,\n      profileStorage,\n      id.userId,\n      rows.map((r) => r.user_id as string | null).filter((u): u is string => u !== null),\n    );\n\n    return reply.send({\n      students: rows.map((r) => ({',
  ],
  [
    "        userId: r.user_id,\n        // Two shapes of the same decision",
    "        userId: r.user_id,\n        // A picture, or the generated avatar (a roster row nobody has claimed has no account).\n        avatar: (r.user_id && faces.get(r.user_id as string)) || { url: null, ...generatedAvatar(r.student_id as string), removable: false },\n        // Two shapes of the same decision",
  ],
  [
    "    return reply.send({\n      moons,\n      student: {\n        userId: profile.rows[0].id,",
    "    const face = (await avatarsFor(app.db, profileStorage, id.userId, [profile.rows[0].id as string])).get(profile.rows[0].id as string);\n    const pic = await app.db.query(\"select avatar_removed_at from profiles where id = $1\", [userId]);\n    return reply.send({\n      moons,\n      student: {\n        avatar: face,\n        // Set when a teacher or the admin removed the picture and the student has not set a new one.\n        pictureRemovedAt: pic.rows[0]?.avatar_removed_at ?? null,\n        userId: profile.rows[0].id,",
  ],
]);

patch("services/api/src/routes/teachers.ts", [
  [
    "export function registerTeacherRoutes(app: FastifyInstance, env: Env, admin: SupabaseAdmin | null): void {",
    "export function registerTeacherRoutes(\n  app: FastifyInstance,\n  env: Env,\n  admin: SupabaseAdmin | null,\n  // The private profile-images bucket (PROFILES, 8 Oct 2026): pictures beside names.\n  profileStorage: BucketStorage | null = null,\n): void {",
  ],
  [
    "    const { staff, classes } = await loadAll(app.db);\n    const teachers = staff.map((t) =>\n      toTeacher(t, classes.filter((c) => t.user_id !== null && c.teacher_id === t.user_id).map(toClass)),\n    );",
    "    const { staff, classes } = await loadAll(app.db);\n    const faces = await avatarsFor(app.db, profileStorage, viewer, staff.map((t) => t.user_id).filter((u): u is string => u !== null));\n    const teachers = staff.map((t) =>\n      toTeacher(t, classes.filter((c) => t.user_id !== null && c.teacher_id === t.user_id).map(toClass), faces),\n    );",
  ],
  [
    '    requireAdmin(await identityFrom(req, env));\n    const { staff, classes } = await loadAll(app.db);',
    '    const viewer = (await identityFrom(req, env)).userId;\n    requireAdmin(await identityFrom(req, env));\n    const { staff, classes } = await loadAll(app.db);',
  ],
  [
    "function toTeacher(r: StaffRow, classes: TeacherClass[]): TeacherRow {\n  return {",
    "function toTeacher(r: StaffRow, classes: TeacherClass[], faces: Map<string, Avatar>): TeacherRow {\n  return {\n    // A picture, or the generated avatar (a roster row nobody has claimed has no account).\n    avatar: (r.user_id && faces.get(r.user_id)) || { url: null, ...generatedAvatar(r.employee_id ?? r.key), removable: false },",
  ],
]);
console.log("patched");
