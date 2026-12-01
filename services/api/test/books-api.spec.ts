import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import { loadEnv } from "../src/env.js";
import { setup, closePool } from "./helpers/rls.js";
import type { SupabaseAdmin } from "../src/routes/auth.js";
import { seedScopeWorld, type ScopeWorld } from "./helpers/scope-world.js";

/**
 * CS2a, the API's door (docs/COURSE-STUDIO-PLAN.md §6.4; db/addendum-books.sql). The API connects as the
 * table owner and bypasses RLS, so every route that lists or opens a stage, a question, a moon or a check
 * asks `stages_read_by()` itself. Another book's chapter is NOT FOUND, never forbidden.
 *
 * Three books, as books-rls.spec.ts: CPE 412 9th ('03', the default), CPE 412 10th ('s10-01'; class B takes
 * it), CPE 499's default ('x1-01'; teacher X's class).
 *
 * Hard rule 8: watched red first, 15 Oct 2026, against the routes before they asked the book.
 */

const JWT_SECRET = "test-secret-at-least-32-characters-long-000000";

function mintToken(userId: string, role: string, studentId?: string): string {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(
    JSON.stringify({
      sub: userId, aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
      app_metadata: { role, ...(studentId ? { student_id: studentId } : {}) },
    }),
  ).toString("base64url");
  return `${h}.${p}.${createHmac("sha256", JWT_SECRET).update(`${h}.${p}`).digest("base64url")}`;
}

class FakeAdmin implements SupabaseAdmin {
  async createUser(): Promise<{ id: string }> { throw new Error("not used"); }
  async deleteUser(): Promise<void> {}
  async updateUser(): Promise<void> {}
}

let app: FastifyInstance;
let sw: ScopeWorld;
const tok: Record<string, string> = {};
const check: Record<string, string> = {};
const item: Record<string, string> = {};
const STAGES = ["03", "s10-01", "x1-01"] as const;

function call(actor: string, method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object) {
  return app.inject({ method, url, headers: { authorization: `Bearer ${tok[actor]}` }, ...(payload ? { payload } : {}) });
}
const ids = (body: { id: string }[]) => body.map((s) => s.id);

beforeAll(async () => {
  sw = await seedScopeWorld();
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:15432/octa",
    EXAM_SALT_SECRET: "x".repeat(40),
    SUPABASE_JWT_SECRET: JWT_SECRET,
    JWT_AUDIENCE: "authenticated",
    ENGINE_VERSION: "1.0.0",
  } as NodeJS.ProcessEnv);
  app = await buildServer(env, null, new FakeAdmin());
  await app.ready();

  await setup(`insert into subjects (code, title) values ('CPE 499', 'A second subject') on conflict (code) do nothing`);
  const bookX = (await setup(
    `insert into subject_books (subject_code, title, edition, is_default) values ('CPE 499', 'Book X', '1st', true) returning id::text`,
  )).rows[0]!.id as string;
  const book10 = (await setup(`select id::text from subject_books where subject_code = 'CPE 412' and edition = '10th'`)).rows[0]!.id as string;
  await setup(
    `insert into stages (id, book_id, act, ordinal, title, published, gradeable, prereq)
     values ('s10-01', $1, 1, 101, 'Tenth edition, chapter 1', true, true, '{}'),
            ('x1-01',  $2, 1, 201, 'Book X, chapter 1',        true, true, '{}')`,
    [book10, bookX],
  );
  const tx = (await setup(
    `insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'tx-bapi@octa-test.local', '{"role":"teacher"}'::jsonb) returning id::text`,
  )).rows[0]!.id as string;
  await setup(`insert into profiles (id, full_name, role) values ($1, 'Teacher X', 'teacher'::user_role)`, [tx]);
  const secX = (await setup(`insert into sections (code, term) values ('BAPI-X', '2026-1') returning id::text`)).rows[0]!.id as string;
  await setup(`insert into classes (section_id, subject_code, teacher_id, term, book_id) values ($1, 'CPE 499', $2, '2026-1', $3)`, [secX, tx, bookX]);
  await setup(`update classes set book_id = $1 where section_id = $2`, [book10, sw.st.B.section]);

  for (const s of STAGES) {
    await setup(
      `insert into objectives (id, stage_id, code, bloom_level, description, status, level, competency)
       values ($1, $2, $1, 'understand', 'a moon', 'live', 3, 'read') on conflict (id) do nothing`,
      [`${s}.9`, s],
    );
    item[s] = (await setup(
      `insert into items (slug, stage_id, type, status, version, bloom, stem_template, correct_spec, distractor_pool)
       values ($1, $2, 'S', 'review', 1, 'understand', 'Q?', '{"value":"a"}'::jsonb, '["b","c","d"]'::jsonb) returning id::text`,
      [`S-${s}-bapi`, s],
    )).rows[0]!.id as string;
    const bp = (await setup(
      `insert into blueprints (name, scope, stage_id, total_items, constraints) values ($1, 'stage', $2, 1, '{"by_type":{"S":1}}'::jsonb) returning id::text`,
      [`bapi ${s}`, s],
    )).rows[0]!.id as string;
    check[s] = (await setup(
      `insert into assessments (blueprint_id, section_id, title) values ($1, null, $2) returning id::text`,
      [bp, `Check ${s}`],
    )).rows[0]!.id as string;
    await setup(`insert into assessment_secrets (assessment_id, exam_salt) values ($1, 'salt-bapi')`, [check[s]]);
    for (const u of [sw.st.A.user, sw.st.B.user]) {
      await setup(`insert into stage_locks (scope, scope_user_id, stage_id, state) values ('user', $1, $2, 'unlocked')`, [u, s]);
    }
  }

  tok.studentA = mintToken(sw.st.A.user, "student", "22-90065");
  tok.studentB = mintToken(sw.st.B.user, "student", "22-9066");
  tok.teacherA = mintToken(sw.w.teacher, "teacher");
  tok.teacherX = mintToken(tx, "teacher");
  tok.admin = mintToken(sw.adminId, "admin");
});

afterAll(async () => {
  await app?.close();
  await closePool();
});

describe("a student's map, reader and checks are their book's", () => {
  it("student A (class on the default) sees the 9th edition and CPE 499's default, never the 10th", async () => {
    const r = await call("studentA", "GET", "/api/v1/stages");
    expect(r.statusCode).toBe(200);
    const s = ids(r.json().nodes);
    expect(s).toContain("03");
    expect(s).toContain("x1-01");
    expect(s).not.toContain("s10-01");
  });
  it("student B (class on the 10th edition) sees the 10th, never the 9th", async () => {
    const s = ids((await call("studentB", "GET", "/api/v1/stages")).json().nodes);
    expect(s).toContain("s10-01");
    expect(s).not.toContain("03");
  });
  it("another book's chapter is not found in the reader", async () => {
    expect((await call("studentA", "GET", "/api/v1/stages/s10-01")).statusCode).toBe(404);
    expect((await call("studentB", "GET", "/api/v1/stages/03")).statusCode).toBe(404);
    expect((await call("studentA", "GET", "/api/v1/stages/03")).statusCode).toBe(200);
  });
  it("another book's stage check cannot be started", async () => {
    const r = await call("studentA", "POST", "/api/v1/attempts", { assessmentId: check["s10-01"] });
    expect(r.statusCode).toBe(404);
    const b = await call("studentB", "POST", "/api/v1/attempts", { assessmentId: check["03"] });
    expect(b.statusCode).toBe(404);
  });
  it("another book's moon cannot be practised or checked", async () => {
    // '03.9' is a live moon of '03', open to B (unlocked) but in the 9th edition; B's class takes the 10th.
    // Before CS2a it answered 409 ("no questions yet"): the moon was found.
    expect((await call("studentB", "POST", "/api/v1/objectives/03.9/journey")).statusCode).toBe(404);
    expect((await call("studentB", "POST", "/api/v1/objectives/03.9/check")).statusCode).toBe(404);
    expect((await call("studentA", "POST", "/api/v1/objectives/03.9/journey")).statusCode).toBe(409);
  });
  it("the competency grid counts only the student's book", async () => {
    const r = await call("studentB", "GET", "/api/v1/progress");
    expect(r.statusCode).toBe(200);
    const cell = r.json().grid.find((g: { level: number; competency: string }) => g.level === 3 && g.competency === "read");
    // B reads s10-01.9 and x1-01.9 (level 3, read), not 03.9.
    expect(cell.objectives).toBe(2);
  });
});

describe("a teacher reads every book of their subjects, nothing of another subject's", () => {
  it("/console/content lists the teacher's subjects' chapters", async () => {
    const a = ids((await call("teacherA", "GET", "/api/v1/console/content")).json().stages);
    expect(a).toEqual(expect.arrayContaining(["03", "s10-01"]));
    expect(a).not.toContain("x1-01");
    const x = ids((await call("teacherX", "GET", "/api/v1/console/content")).json().stages);
    expect(x).toEqual(["x1-01"]);
    const all = ids((await call("admin", "GET", "/api/v1/console/content")).json().stages);
    expect(all).toEqual(expect.arrayContaining(["03", "s10-01", "x1-01"]));
  });
  it("another subject's chapter is not found in the Studio", async () => {
    for (const url of ["/api/v1/console/content/03", "/api/v1/console/content/03/moons", "/api/v1/console/content/03/working"]) {
      expect((await call("teacherX", "GET", url)).statusCode, url).toBe(404);
    }
    expect((await call("teacherA", "GET", "/api/v1/console/content/03")).statusCode).toBe(200);
  });
  it("/console/items lists only the teacher's subjects' questions, and another's is not found", async () => {
    const x = (await call("teacherX", "GET", "/api/v1/console/items?limit=500")).json().items.map((i: { stageId: string }) => i.stageId);
    expect(new Set(x)).toEqual(new Set(["x1-01"]));
    const a = (await call("teacherA", "GET", "/api/v1/console/items?limit=500")).json().items.map((i: { stageId: string }) => i.stageId);
    expect(a).not.toContain("x1-01");
    expect((await call("teacherX", "GET", `/api/v1/console/items/${item["03"]}/preview`)).statusCode).toBe(404);
    expect((await call("teacherX", "PATCH", `/api/v1/console/items/${item["03"]}/status`, { status: "draft", reason: "test" })).statusCode).toBe(404);
    const exp = await call("teacherX", "POST", "/api/v1/console/items/export", { ids: [item["03"], item["x1-01"]] });
    expect(exp.json().items.map((i: { stageId?: string }) => i.stageId)).not.toContain("03");
  });
  it("a teacher cannot write a question into another subject's chapter", async () => {
    const r = await call("teacherX", "POST", "/api/v1/console/items", {
      slug: "S-03-intruder", stageId: "03", type: "S", bloom: "understand",
      stemTemplate: "Which mechanism lets a device write to memory without the CPU?",
      correctSpec: { value: "Direct memory access" }, distractorPool: ["Programmed I/O", "Interrupt-driven I/O", "Memory-mapped I/O"],
    });
    expect(r.statusCode).toBe(404);
  });
  it("/console/assessments shows only the stage checks of the teacher's subjects", async () => {
    const x = (await call("teacherX", "GET", "/api/v1/console/assessments")).json().assessments.map((a: { id: string }) => a.id);
    expect(x).toContain(check["x1-01"]);
    expect(x).not.toContain(check["03"]);
    expect(x).not.toContain(check["s10-01"]);
  });
  it("/console/locks shows the teacher's subjects' chapters and refuses another's", async () => {
    const x = ids((await call("teacherX", "GET", "/api/v1/console/locks")).json().stages);
    expect(x).toEqual(["x1-01"]);
    const r = await call("teacherX", "POST", "/api/v1/console/locks", { scope: "mine", stageId: "03", state: "locked", reason: "not mine" });
    expect(r.statusCode).toBe(404);
  });
  it("Lecture Mode offers only the teacher's subjects' live questions", async () => {
    const r = await call("teacherX", "GET", "/api/v1/console/live/options");
    expect(r.statusCode).toBe(200);
    expect(r.json().items.map((i: { stageId: string }) => i.stageId)).not.toContain("03");
  });
});
