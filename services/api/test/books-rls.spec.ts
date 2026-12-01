import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { runAs, setup, anon, authenticated, closePool, denialReason, type Actor, type QueryResult } from "./helpers/rls.js";
import { seedScopeWorld, type ScopeWorld } from "./helpers/scope-world.js";

/**
 * CS2a: the data keyed by book (db/addendum-books.sql, the twenty-fifth SQL file; docs/COURSE-STUDIO-PLAN.md
 * §6.4 and §6.6; instructor rulings 15 Oct 2026).
 *
 *   key       every stage has a book; CPE 412's '00'..'18' stay on the 9th edition, the default book;
 *             content_subject_of() reads the book; a chapter's ordinal is unique within its book only
 *   student   reads the stages, moons, lesson text and stage checks of ONE book per subject: their class's,
 *             else the subject's default. Never another book's. Their own old progress is kept (ruled)
 *   teacher   reads every book of a subject they hold a class of (ruled), nothing of another subject's;
 *             a teacher with no class at all reads every subject's default book (ruled)
 *   admin     reads every book
 *
 * Three books: CPE 412 9th ('03', the default), CPE 412 10th ('s10-01'), and CPE 499's default ('x1-01').
 * Class B takes the 10th edition; class A takes CPE 412's default; nobody has a CPE 499 class but teacher X.
 *
 * Hard rule 8: watched red first, 15 Oct 2026, against a database without the twenty-fifth file.
 */

let sw: ScopeWorld;
const actors: Record<string, Actor> = {};
let teacherXId = "";
let classlessId = "";
let book10 = "";
let bookX = "";
const check: Record<string, string> = {};

const STAGES = ["03", "s10-01", "x1-01"] as const;
type Stage = (typeof STAGES)[number];

const readable = (r: QueryResult) => {
  if (r.error?.code === "42P01" || r.error?.code === "42703" || r.error?.code === "42883") {
    throw new Error(`a missing table, column or function proves nothing: ${r.error.message}`);
  }
  return r.error === null && r.rowCount > 0;
};

beforeAll(async () => {
  sw = await seedScopeWorld();

  await setup(`insert into subjects (code, title) values ('CPE 499', 'A second subject') on conflict (code) do nothing`);
  bookX = (await setup(
    `insert into subject_books (subject_code, title, edition, is_default) values ('CPE 499', 'Book X', '1st', true) returning id::text`,
  )).rows[0]!.id as string;
  book10 = (await setup(
    `select id::text from subject_books where subject_code = 'CPE 412' and edition = '10th'`,
  )).rows[0]!.id as string;

  await setup(
    `insert into stages (id, book_id, act, ordinal, title, published, gradeable, prereq)
     values ('s10-01', $1, 1, 101, 'Tenth edition, chapter 1', true, true, '{}'),
            ('x1-01',  $2, 1, 201, 'Book X, chapter 1',        true, true, '{}')`,
    [book10, bookX],
  );

  const ids = await setup(
    `insert into auth.users (id, email, raw_app_meta_data) values
       (gen_random_uuid(), 'tx-books@octa-test.local', '{"role":"teacher"}'::jsonb),
       (gen_random_uuid(), 'cl-books@octa-test.local', '{"role":"student"}'::jsonb)
     returning id::text`,
  );
  [teacherXId, classlessId] = ids.rows.map((r) => r.id as string) as [string, string];
  await setup(
    `insert into profiles (id, full_name, role) values ($1, 'Teacher X', 'teacher'::user_role), ($2, 'Classless', 'student'::user_role)`,
    [teacherXId, classlessId],
  );
  const secX = (await setup(`insert into sections (code, term) values ('BOOKS-X', '2026-1') returning id::text`)).rows[0]!.id as string;
  await setup(
    `insert into classes (section_id, subject_code, teacher_id, term, book_id) values ($1, 'CPE 499', $2, '2026-1', $3)`,
    [secX, teacherXId, bookX],
  );
  // Class B moves to the 10th edition.
  await setup(`update classes set book_id = $1 where section_id = $2`, [book10, sw.st.B.section]);

  for (const s of STAGES) {
    const o = `${s}.1`;
    await setup(
      `insert into objectives (id, stage_id, code, bloom_level, description, status)
       values ($1, $2, $1, 'understand', 'a moon', 'live') on conflict (id) do nothing`,
      [o, s],
    );
    await setup(`insert into content_blocks (stage_id, ordinal, kind, body_md) values ($1, 50, 'prose', 'lesson text')`, [s]);
    await setup(
      `insert into items (slug, stage_id, type, status, version, bloom, stem_template, correct_spec, distractor_pool)
       values ($1, $2, 'S', 'review', 1, 'understand', 'Q?', '{"value":"a"}'::jsonb, '["b","c","d"]'::jsonb)`,
      [`S-${s}-books`, s],
    );
    const bp = (await setup(
      `insert into blueprints (name, scope, stage_id, total_items, constraints) values ($1, 'stage', $2, 1, '{}'::jsonb) returning id::text`,
      [`books ${s}`, s],
    )).rows[0]!.id as string;
    check[s] = (await setup(
      `insert into assessments (blueprint_id, section_id, title) values ($1, null, $2) returning id::text`,
      [bp, `Check ${s}`],
    )).rows[0]!.id as string;
    await setup(
      `insert into chapter_drafts (stage_id, blocks, draft_hash) values ($1, '[{"kind":"prose"}]'::jsonb, 'h') on conflict (stage_id) do nothing`,
      [s],
    );
    await setup(
      `insert into stage_summaries (stage_id, draft, draft_hash) values ($1, 'a summary', 'h') on conflict (stage_id) do nothing`,
      [s],
    );
    await setup(
      `insert into figures (id, stage_id, title, svg, svg_hash) values ($1, $2, 'fig', $3, 'h') on conflict (id) do nothing`,
      [`77-${s.replace(/[^a-z0-9]/g, "")}`, s, `<svg xmlns="http://www.w3.org/2000/svg">${"x".repeat(40)}</svg>`],
    );
    // Every student may open every planet: the lock is not what is tested here.
    for (const u of [sw.st.A.user, sw.st.B.user, classlessId]) {
      await setup(`insert into stage_locks (scope, scope_user_id, stage_id, state) values ('user', $1, $2, 'unlocked')`, [u, s]);
    }
  }

  actors.studentA = authenticated(sw.st.A.user, "student", "studentA");
  actors.studentB = authenticated(sw.st.B.user, "student", "studentB");
  actors.classless = authenticated(classlessId, "student", "classless");
  actors.teacherA = authenticated(sw.w.teacher, "teacher", "teacherA");
  actors.teacherX = authenticated(teacherXId, "teacher", "teacherX");
  actors.teacherNone = authenticated(sw.teacherNoneId, "teacher", "teacherNone");
  actors.admin = authenticated(sw.adminId, "admin", "admin");
  actors.anon = anon;
});

afterAll(async () => {
  await closePool();
});

describe("every stage has a book", () => {
  it("CPE 412's chapters stay on the 9th edition, the default book", async () => {
    const r = await setup(
      `select count(*)::int as n from stages s join subject_books b on b.id = s.book_id
        where s.id ~ '^[0-9]{2}$' and b.subject_code = 'CPE 412' and b.edition = '9th' and b.is_default`,
    );
    const all = await setup(`select count(*)::int as n from stages where id ~ '^[0-9]{2}$'`);
    expect(r.rows[0]!.n).toBe(all.rows[0]!.n);
    expect(all.rows[0]!.n).toBeGreaterThanOrEqual(20); // '00'..'18' and the fixture's '99'
  });
  it("a stage without a book is refused", async () => {
    await expect(setup(`update stages set book_id = null where id = '03'`)).rejects.toThrow();
  });
  it("content_subject_of() reads the stage's book", async () => {
    const r = await setup(`select content_subject_of('03') as a, content_subject_of('s10-01') as b, content_subject_of('x1-01') as c`);
    expect(r.rows[0]).toEqual({ a: "CPE 412", b: "CPE 412", c: "CPE 499" });
  });
  it("a chapter's ordinal is unique within its book, not across books", async () => {
    await setup(
      `insert into stages (id, book_id, act, ordinal, title, published, gradeable) values ('s10-02', $1, 1, 3, 'Tenth, ch 3', false, true)`,
      [book10],
    );
    await expect(
      setup(`insert into stages (id, book_id, act, ordinal, title) values ('s10-03', $1, 1, 3, 'a twin')`, [book10]),
    ).rejects.toThrow();
    await setup(`delete from stages where id = 's10-02'`);
  });
});

// Who reads which book: true = reads it.
const STUDENT_READS: Record<string, Record<Stage, boolean>> = {
  studentA: { "03": true, "s10-01": false, "x1-01": true },   // class on the default; no CPE 499 class: its default
  studentB: { "03": false, "s10-01": true, "x1-01": true },   // class on the 10th edition
  classless: { "03": true, "s10-01": false, "x1-01": true },  // no class: every subject's default
};
const STAFF_READS: Record<string, Record<Stage, boolean>> = {
  teacherA: { "03": true, "s10-01": true, "x1-01": false },   // every book of CPE 412 (ruled)
  teacherX: { "03": false, "s10-01": false, "x1-01": true },
  // No class at all: every subject's DEFAULT book (ruled 15 Oct: as before, so the shared papers and typing in
  // the Studio stay any teacher's; approving still needs a class of the subject).
  teacherNone: { "03": true, "s10-01": false, "x1-01": true },
  admin: { "03": true, "s10-01": true, "x1-01": true },
};

const STUDENT_TABLES: [string, string][] = [
  ["the stage", "select 1 from stages where id = $1"],
  ["its moons", "select 1 from objectives where stage_id = $1"],
  ["its live moons", "select 1 from live_objectives where stage_id = $1"],
  ["its lesson text", "select 1 from content_blocks where stage_id = $1"],
];

describe("a student reads one book per subject, never another", () => {
  for (const [who, reads] of Object.entries(STUDENT_READS)) {
    for (const s of STAGES) {
      for (const [what, sql] of STUDENT_TABLES) {
        it(`${who} ${reads[s] ? "READS" : "is DENIED"} ${what} of ${s}`, async () => {
          const r = await runAs(actors[who]!, sql, [s]);
          expect(readable(r), `${who} ${what} ${s}: ${denialReason(r)}`).toBe(reads[s]);
        });
      }
      it(`${who} ${reads[s] ? "READS" : "is DENIED"} the stage check of ${s}`, async () => {
        const r = await runAs(actors[who]!, "select 1 from assessments where id = $1", [check[s]]);
        expect(readable(r), `${who} check ${s}: ${denialReason(r)}`).toBe(reads[s]);
      });
    }
  }
  it("anon reads no stage of any book", async () => {
    for (const s of STAGES) {
      const r = await runAs(actors.anon!, "select 1 from stages where id = $1", [s]);
      expect(r.error !== null || r.rowCount === 0).toBe(true);
    }
  });
  it("no student reads an item of any book (unchanged)", async () => {
    for (const who of Object.keys(STUDENT_READS)) {
      const r = await runAs(actors[who]!, "select 1 from items where stage_id = any($1)", [STAGES as unknown as string[]]);
      expect(r.error !== null || r.rowCount === 0, `${who} read an item`).toBe(true);
    }
  });
  it("a student whose class moved books keeps their own old progress (ruled), and it is still theirs alone", async () => {
    // Student B's seeded progress is on '00', a 9th-edition stage; class B now takes the 10th.
    const own = await runAs(actors.studentB!, "select 1 from stage_progress where user_id = $1 and stage_id = '00'", [sw.st.B.user]);
    expect(readable(own), denialReason(own)).toBe(true);
    const other = await runAs(actors.teacherX!, "select 1 from stage_progress where user_id = $1", [sw.st.B.user]);
    expect(readable(other), "teacher X read class B's progress").toBe(false);
  });
});

const STAFF_TABLES: [string, string][] = [
  ["the stage", "select 1 from stages where id = $1"],
  ["its moons", "select 1 from objectives where stage_id = $1"],
  ["its lesson text", "select 1 from content_blocks where stage_id = $1"],
  ["its questions", "select 1 from items where stage_id = $1"],
  ["its blueprints", "select 1 from blueprints where stage_id = $1"],
  ["its chapter draft", "select 1 from chapter_drafts where stage_id = $1"],
  ["its summary draft", "select 1 from stage_summaries where stage_id = $1"],
  ["its figures", "select 1 from figures where stage_id = $1"],
];

describe("a teacher reads every book of their subjects and nothing of another subject's", () => {
  for (const [who, reads] of Object.entries(STAFF_READS)) {
    for (const s of STAGES) {
      for (const [what, sql] of STAFF_TABLES) {
        it(`${who} ${reads[s] ? "READS" : "is DENIED"} ${what} of ${s}`, async () => {
          const r = await runAs(actors[who]!, sql, [s]);
          expect(readable(r), `${who} ${what} ${s}: ${denialReason(r)}`).toBe(reads[s]);
        });
      }
      it(`${who} ${reads[s] ? "READS" : "is DENIED"} the stage check of ${s}`, async () => {
        const r = await runAs(actors[who]!, "select 1 from assessments where id = $1", [check[s]]);
        expect(readable(r), `${who} check ${s}: ${denialReason(r)}`).toBe(reads[s]);
      });
    }
  }
  it("a teacher cannot write another subject's stage through a token", async () => {
    const r = await runAs(actors.teacherA!, "update stages set title = 'mine now' where id = 'x1-01' returning 1");
    expect(r.error !== null || r.rowCount === 0, "teacher A retitled a CPE 499 stage").toBe(true);
  });
});

describe("the deciding functions", () => {
  it("books_read_by() answers per account, for the API", async () => {
    const r = await setup(
      `select (select array_agg(b order by b) from books_read_by($1) b) as a,
              (select array_agg(b order by b) from books_read_by($2) b) as x`,
      [sw.st.B.user, teacherXId],
    );
    expect(new Set(r.rows[0]!.a as string[])).toEqual(new Set([book10, bookX]));
    expect(r.rows[0]!.x).toEqual([bookX]);
  });
  it("an ended class's book stops applying to its students", async () => {
    // Student E's class (CPE 412) is ended: they read the default, as a classless student does.
    const r = await setup(`select array_agg(b::text) as a from books_read_by($1) b`, [sw.st.E.user]);
    const def = (await setup(`select id::text from subject_books where subject_code = 'CPE 412' and is_default`)).rows[0]!.id;
    expect(r.rows[0]!.a).toContain(def);
  });
  it("a class on a book with no published chapter reads the default until one is published (ruled 15 Oct)", async () => {
    // The deployment's BSCPE-2A was set to the 10th edition before it had chapters: its student kept the 9th.
    await setup(
      `insert into subject_books (subject_code, title, author, edition)
       select 'CPE 412', 'Computer Organization and Architecture: Designing for Performance', 'William Stallings', '11th'
        where not exists (select 1 from subject_books where subject_code = 'CPE 412' and edition = '11th')`,
    );
    const book11 = (await setup(`select id::text from subject_books where subject_code = 'CPE 412' and edition = '11th'`)).rows[0]!.id as string;
    await setup(`update classes set book_id = $1 where section_id = $2`, [book11, sw.st.D.section]);
    const def = (await setup(`select id::text from subject_books where subject_code = 'CPE 412' and is_default`)).rows[0]!.id;
    const before = (await setup(`select array_agg(b::text) as a from books_read_by($1) b`, [sw.st.D.user])).rows[0]!.a as string[];
    expect(before).toContain(def);
    expect(before).not.toContain(book11);
    const d = authenticated(sw.st.D.user, "student", "studentD");
    expect(readable(await runAs(d, "select 1 from stages where id = '03'")), "D lost the 9th edition").toBe(true);

    // An unpublished chapter is not enough; a published one moves the class.
    await setup(`insert into stages (id, book_id, act, ordinal, title, published) values ('s11-01', $1, 1, 1, 'Eleventh, ch 1', false)`, [book11]);
    expect((await setup(`select array_agg(b::text) as a from books_read_by($1) b`, [sw.st.D.user])).rows[0]!.a).toContain(def);
    await setup(`update stages set published = true where id = 's11-01'`);
    const after = (await setup(`select array_agg(b::text) as a from books_read_by($1) b`, [sw.st.D.user])).rows[0]!.a as string[];
    expect(after).toContain(book11);
    expect(after).not.toContain(def);
    await setup(`delete from stages where id = 's11-01'`);
    await setup(`update classes set book_id = null where section_id = $1`, [sw.st.D.section]);
  });
  it("no token asks books_read_by() about another account", async () => {
    const r = await runAs(actors.studentA!, "select * from books_read_by($1)", [sw.st.B.user]);
    expect(r.error, "a token executed books_read_by").not.toBeNull();
  });
  it("an approver must teach the stage's own subject", async () => {
    const r = await setup(`select approval_verdict($1, null, 'x1-01') as v, approval_verdict($2, null, 'x1-01') as w`, [sw.w.teacher, teacherXId]);
    expect(r.rows[0]).toEqual({ v: "not_subject_teacher", w: "ok" });
  });
});
