import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { identityFrom, requireStaff } from "../auth.js";
import { errors } from "../errors.js";
import { withTransaction } from "../db.js";
import { loadAttempt, loadResolvedPaper } from "../repo/engine-repo.js";
import { answerText } from "../engine/grade.js";
import type { Env } from "../env.js";
import { computeGradebook, toCsv } from "../gradebook/compute.js";
import { loadGradebookInput } from "../gradebook/load.js";
import { AuditQuery, type SystemAudit } from "@octa/contracts";
import type { BucketStorage } from "../chat/storage.js";
import { avatarsFor, generatedAvatar } from "../avatars.js";
import {
  assertReadsStage, assertReadsUser, assertWritesSection, assertWritesUser, attemptOwner, sectionFilter, staffScope,
} from "../scope.js";
import { presentInvariant, summariseRun, type InvariantRow } from "../audit/invariants.js";
import { AUDIT_EXPORT_MAX, loadAuditExport, loadAuditPage, toAuditCsv } from "../audit/log.js";

/**
 * The teacher console API.
 *
 * Two rules run through all of it:
 *
 *   - Every write that changes student-visible state writes to `audit_log`
 *     with an actor and a reason. If a grade is ever challenged, that table is
 *     the evidence.
 *   - A lock override REQUIRES a reason. INV-22 checks for it, and a toggle
 *     that does not record why is a toggle nobody can explain in December.
 */

export function registerConsoleRoutes(
  app: FastifyInstance,
  env: Env,
  // The private profile-images bucket (PROFILES, 8 Oct 2026): pictures beside names.
  profileStorage: BucketStorage | null = null,
): void {
  /* ----------------------------------------------------------
   * GET /api/v1/console/roster
   * -------------------------------------------------------- */
  /* ----------------------------------------------------------
   * GET /api/v1/console/classes/mine   (T2)
   *
   * The classes this person holds, so a page can say "you don't hold a class yet" instead of
   * showing a blank. The admin's list is their own classes too: reading everyone's is not holding.
   * -------------------------------------------------------- */
  app.get("/api/v1/console/classes/mine", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const { rows } = await app.db.query(
      `select c.id::text as id, c.section_id::text as section_id, s.code as section_code, c.subject_code,
              c.term, (c.ended_at is not null) as ended,
              (select count(*)::int from profiles p
                where p.section_id = c.section_id and p.role = 'student' and p.deleted_at is null) as students
         from classes c join sections s on s.id = c.section_id
        where c.teacher_id = $1
        order by s.code, c.term`,
      [id.userId],
    );
    return reply.send({
      classes: rows.map((r) => ({
        id: r.id,
        sectionId: r.section_id,
        sectionCode: r.section_code,
        subject: r.subject_code,
        term: r.term,
        ended: r.ended === true,
        students: Number(r.students),
      })),
    });
  });

  app.get("/api/v1/console/roster", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);

    // T2: the students of the classes this teacher holds (the admin: every class's).
    const params: unknown[] = [];
    const reach = sectionFilter(scope, "read", "d.section_id", params);
    const { rows } = await app.db.query(
      `select d.student_id, d.full_name, d.status, d.claimed_at,
              d.section_id, s.code as section_code,
              p.id as user_id, p.deleted_at,
              (select count(*)::int from attempts a where a.user_id = p.id) as attempts,
              (select round(avg(sp.mastery) * 100)::int
                 from stage_progress sp where sp.user_id = p.id) as avg_mastery
         from student_directory d
         left join sections s on s.id = d.section_id
         left join profiles p on p.student_id = d.student_id
        where ${reach}
        order by d.student_id`,
      params,
    );
    const sparams: unknown[] = [];
    const sections = await app.db.query(
      `select id, code, term from sections where ${sectionFilter(scope, "read", "id", sparams)} order by code`,
      sparams,
    );
    const faces = await avatarsFor(
      app.db,
      profileStorage,
      id.userId,
      rows.map((r) => r.user_id as string | null).filter((u): u is string => u !== null),
    );

    return reply.send({
      students: rows.map((r) => ({
        studentId: r.student_id,
        fullName: r.full_name,
        status: r.status,
        claimedAt: r.claimed_at,
        sectionId: r.section_id,
        sectionCode: r.section_code,
        userId: r.user_id,
        // A picture, or the generated avatar (a roster row nobody has claimed has no account).
        avatar: (r.user_id && faces.get(r.user_id as string)) || { url: null, ...generatedAvatar(r.student_id as string), removable: false },
        // Two shapes of the same decision: a registered student's profile is
        // soft-deleted; a row nobody has claimed yet is disabled, which the
        // claim's `where status = 'unclaimed'` refuses.
        deactivated: r.deleted_at !== null || r.status === "disabled",
        // True: the class is read-only to this actor (it has ended, or another teacher holds it).
        readOnly: !scope.writes(r.section_id as string | null),
        attempts: Number(r.attempts ?? 0),
        avgMastery: r.avg_mastery === null ? null : Number(r.avg_mastery),
      })),
      // `held`: this actor may write to the class (it is theirs and has not ended); false = read-only.
      sections: sections.rows.map((s) => ({ id: s.id, code: s.code, term: s.term, held: scope.writes(s.id as string) })),
    });
  });

  /* ----------------------------------------------------------
   * POST /api/v1/console/roster/import   (staff only, dry-run by default)
   *
   * Lived in routes/auth.ts until 25 Sep 2026, which mounts only when a
   * Supabase admin client is configured. The import needs no Supabase admin,
   * so on the local stack it simply did not exist: a 404 behind the button.
   * -------------------------------------------------------- */
  const RosterBody = z.object({
    /** The section for every row that does not name its own. Created if new. */
    sectionCode: z.string().trim().min(1),
    term: z.string().trim().min(1).default("2026-1"),
    rows: z
      .array(
        z.object({
          studentId: z.string().trim().min(1),
          fullName: z.string().trim().min(1),
          /** Optional third column. Must already exist; see `unknown-section`. */
          sectionCode: z.string().trim().min(1).optional(),
        }),
      )
      .max(500),
    apply: z.boolean().default(false),
  });

  /*
   * The plan, row by row, BEFORE anything is written (PAGE-SPECS.md
   * §/console/roster: "new / existing / conflicting"). Four outcomes:
   *
   *   insert     not on the roster yet
   *   unchanged  on the roster already, exactly as written
   *   update     on the roster, not registered, and the name or section differs
   *   conflict   will NOT be written, and says why:
   *                registered       the student has claimed this row. A claimed
   *                                 row is never overwritten; a section change
   *                                 for them is the section move, which asks why
   *                duplicate        the same ID twice in one file. Neither line
   *                                 is guessed at
   *                unknown-section  a row names a section that does not exist.
   *                                 Only the dialog's own section may be created
   *
   * The dry run and the apply compute the SAME plan from the same rows, so what
   * the teacher previewed is what is written.
   */
  app.post("/api/v1/console/roster/import", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);

    const body = RosterBody.safeParse(req.body);
    if (!body.success) throw errors.badRequest("That roster could not be read.");
    const { sectionCode, term, rows, apply } = body.data;

    const existing = await app.db.query<{
      student_id: string; full_name: string; status: string; section_code: string | null; section_id: string | null;
    }>(
      `select d.student_id, d.full_name, d.status, s.code as section_code, d.section_id
         from student_directory d left join sections s on s.id = d.section_id
        where d.student_id = any($1)`,
      [rows.map((r) => r.studentId)],
    );
    const known = new Map(existing.rows.map((r) => [r.student_id, r]));
    const allSections = (await app.db.query<{ id: string; code: string }>("select id, code from sections")).rows;
    // T2: the sections this actor may import INTO are the ones they hold and that have not ended, plus
    // the dialog's own section when it is NEW (which makes the actor its teacher). Naming a section
    // someone else holds is a refusal that does not say whose it is.
    const dialogSection = allSections.find((s) => s.code === sectionCode);
    if (dialogSection && !scope.writes(dialogSection.id)) {
      throw errors.conflict("That section already exists and is not yours to import into. Pick another code.");
    }
    const sections = new Set(allSections.filter((s) => scope.writes(s.id)).map((s) => s.code));
    sections.add(sectionCode);
    const seen = new Map<string, number>();
    for (const r of rows) seen.set(r.studentId, (seen.get(r.studentId) ?? 0) + 1);

    const plan = rows.map((r) => {
      const target = r.sectionCode ?? sectionCode;
      const cur = known.get(r.studentId);
      const current = cur
        ? { fullName: cur.full_name, sectionCode: cur.section_code, status: cur.status }
        : null;
      const base = { studentId: r.studentId, fullName: r.fullName, sectionCode: target, current };
      if (seen.get(r.studentId)! > 1) return { ...base, action: "conflict" as const, why: "duplicate" as const };
      if (!sections.has(target)) return { ...base, action: "conflict" as const, why: "unknown-section" as const };
      if (!cur) return { ...base, action: "insert" as const };
      // A student already on another teacher's roster (or in a class that has ended, or the admin's
      // read-only view of one) is not this actor's to write, and the row does not say whose they are.
      if (cur.section_id !== null && !scope.writes(cur.section_id)) {
        return { ...base, current: null, action: "conflict" as const, why: "other-class" as const };
      }
      const same = cur.full_name === r.fullName && cur.section_code === target;
      if (same) return { ...base, action: "unchanged" as const };
      if (cur.status === "claimed") return { ...base, action: "conflict" as const, why: "registered" as const };
      return { ...base, action: "update" as const };
    });

    const count = (a: string) => plan.filter((p) => p.action === a).length;
    const summary = {
      insert: count("insert"), update: count("update"),
      unchanged: count("unchanged"), conflict: count("conflict"),
    };

    // Dry run is the DEFAULT. A roster import that silently rewrites 40 rows
    // because someone forgot a flag is not recoverable without the audit log.
    if (!apply) {
      return reply.send({ dryRun: true, summary, plan });
    }

    await withTransaction(app.db, async (client) => {
      const { rows: own } = await client.query(
        `insert into sections (code, term, teacher_id) values ($1, $2, $3)
         on conflict (code) do update set term = excluded.term
         returning id`,
        [sectionCode, term, id.userId],
      );
      // A section's creator holds its class from the first moment, teacher or admin (instructor,
      // 9 Oct 2026). Only CPE 412 has content, so that is the subject until a second one exists.
      await client.query(
        `insert into classes (section_id, subject_code, teacher_id, term)
         values ($1, 'CPE 412', $2, $3)
         on conflict (section_id, subject_code, term) do nothing`,
        [own[0]!.id, id.userId, term],
      );
      const { rows: all } = await client.query<{ id: string; code: string }>("select id, code from sections");
      const sectionId = new Map(all.map((s) => [s.code, s.id]));
      sectionId.set(sectionCode, own[0]!.id);

      for (const p of plan) {
        if (p.action !== "insert" && p.action !== "update") continue;
        // `status` is left alone on update: re-importing never reactivates a
        // row someone disabled. That is its own audited action.
        await client.query(
          `insert into student_directory (student_id, full_name, section_id, status)
           values ($1, $2, $3, 'unclaimed')
           on conflict (student_id) do update
             set full_name = excluded.full_name, section_id = excluded.section_id`,
          [p.studentId, p.fullName, sectionId.get(p.sectionCode)],
        );
      }

      await client.query(
        `insert into audit_log (actor_id, action, target_type, target_id, payload)
         values ($1, 'roster.import', 'section', $2, $3)`,
        [
          id.userId, sectionCode,
          JSON.stringify({
            summary,
            inserted: plan.filter((p) => p.action === "insert").map((p) => p.studentId),
            updated: plan.filter((p) => p.action === "update").map((p) => p.studentId),
          }),
        ],
      );
    });

    return reply.send({ dryRun: false, summary });
  });

  /* ----------------------------------------------------------
   * POST /api/v1/console/roster/status   { studentId, active, reason }
   *
   * Deactivate and reactivate. V-20: a student is never deleted, because the
   * append-only trigger on `responses` blocks the cascade and because their
   * record is evidence. Deactivation is the supported path:
   *
   *   registered      profiles.deleted_at. `identityFrom()` then refuses every
   *                   API request they make, and `/auth/resolve` refuses their ID
   *   not registered  student_directory.status = 'disabled', so the ID cannot
   *                   be claimed
   *
   * Nothing they did is removed: attempts, responses and grades stay. A reason
   * is required both ways, because in December "why could this student not sign
   * in?" is answered from `audit_log` or not at all.
   * -------------------------------------------------------- */
  const StatusBody = z.object({
    studentId: z.string().trim().min(1),
    active: z.boolean(),
    reason: z.string().trim().min(3),
  });

  app.post("/api/v1/console/roster/status", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    const parsed = StatusBody.safeParse(req.body);
    if (!parsed.success) {
      throw errors.badRequest("Say why, in a few words. The reason goes to the audit log.");
    }
    const b = parsed.data;

    const result = await withTransaction(app.db, async (client) => {
      const { rows } = await client.query<{ full_name: string; status: string; user_id: string | null; section_id: string | null }>(
        `select d.full_name, d.status, p.id as user_id, d.section_id
           from student_directory d left join profiles p on p.student_id = d.student_id
          where d.student_id = $1
          for update of d`,
        [b.studentId],
      );
      const row = rows[0];
      // Outside this teacher's reach it is the same answer as an ID that does not exist.
      if (!row || !scope.reads(row.section_id)) throw errors.badRequest("That student is not on the roster. Nothing was changed.");
      // Recovery is the admin's even on a class they do not hold (a student locked out while their
      // teacher is away); everyone else needs a class they hold that has not ended.
      if (!scope.admin && !scope.writes(row.section_id)) {
        throw errors.forbidden("This class has ended, so you can read it and not change it.");
      }

      if (row.user_id) {
        await client.query(
          b.active
            ? "update profiles set deleted_at = null where id = $1"
            : "update profiles set deleted_at = coalesce(deleted_at, now()) where id = $1",
          [row.user_id],
        );
      } else if (row.status !== "claimed") {
        await client.query(
          "update student_directory set status = $2 where student_id = $1",
          [b.studentId, b.active ? "unclaimed" : "disabled"],
        );
      }

      await client.query(
        `insert into audit_log (actor_id, action, target_type, target_id, payload)
         values ($1, $2, 'student', $3, $4)`,
        [
          id.userId, b.active ? "roster.reactivate" : "roster.deactivate", b.studentId,
          JSON.stringify({ reason: b.reason, fullName: row.full_name, registered: row.user_id !== null }),
        ],
      );
      return { fullName: row.full_name, registered: row.user_id !== null };
    });

    return reply.send({ ok: true, active: b.active, ...result });
  });

  /* ----------------------------------------------------------
   * POST /api/v1/console/roster/section   { studentIds, sectionId, reason }
   *
   * The bulk section move. A section is what section-scope lock overrides and
   * assessment windows read, so moving a student changes what they can open and
   * sit: a reason is required, and every student gets their own audit row.
   *
   * The roster row AND the profile move. `profiles.section_id` is what
   * `is_stage_unlocked()` and the assessments read; moving only the directory
   * would change the console and nothing a student sees.
   *
   * All or nothing: one unknown ID refuses the whole move.
   * -------------------------------------------------------- */
  const SectionBody = z.object({
    studentIds: z.array(z.string().trim().min(1)).min(1).max(500),
    sectionId: z.string().uuid(),
    reason: z.string().trim().min(3),
  });

  app.post("/api/v1/console/roster/section", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    const parsed = SectionBody.safeParse(req.body);
    if (!parsed.success) {
      throw errors.badRequest("Pick a section and say why. The reason goes to the audit log.");
    }
    const b = parsed.data;
    const ids = [...new Set(b.studentIds)];

    const section = await app.db.query<{ code: string }>("select code from sections where id = $1", [b.sectionId]);
    if (section.rows.length === 0) throw errors.badRequest("That section does not exist. Nothing was changed.");
    const to = section.rows[0]!.code;
    // Into a class held and not ended; a class someone else holds is not found.
    assertWritesSection(scope, b.sectionId);

    await withTransaction(app.db, async (client) => {
      const found = await client.query<{ student_id: string; code: string | null; section_id: string | null }>(
        `select d.student_id, s.code, d.section_id
           from student_directory d left join sections s on s.id = d.section_id
          where d.student_id = any($1)
          for update of d`,
        [ids],
      );
      // Out of a class held and not ended (or a student with no section yet). A student outside the
      // reach counts as missing: the message does not say they exist.
      const rows = found.rows.filter((r) => scope.reads(r.section_id));
      const missing = ids.length - rows.length;
      if (rows.some((r) => r.section_id !== null && !scope.writes(r.section_id))) {
        throw errors.forbidden("One of those students is in a class you can read and not change.");
      }
      if (missing > 0) {
        throw errors.badRequest(
          `${missing} of those students ${missing === 1 ? "is" : "are"} not on the roster. Nothing was changed.`,
        );
      }
      await client.query("update student_directory set section_id = $2 where student_id = any($1)", [ids, b.sectionId]);
      await client.query("update profiles set section_id = $2 where student_id = any($1)", [ids, b.sectionId]);
      for (const r of rows) {
        await client.query(
          `insert into audit_log (actor_id, action, target_type, target_id, payload)
           values ($1, 'roster.section', 'student', $2, $3)`,
          [id.userId, r.student_id, JSON.stringify({ reason: b.reason, from: r.code, to })],
        );
      }
    });

    return reply.send({ ok: true, moved: ids.length, sectionCode: to });
  });

  /* ----------------------------------------------------------
   * GET /api/v1/console/locks
   * The students x stages matrix, and every section and global override.
   *
   * Who set an override and when come back with the reason (PAGE-SPECS.md
   * §/console/locks: "shows who overrode it, when, and why"). They were
   * selected here from the start and then dropped on the way out.
   * -------------------------------------------------------- */
  app.get("/api/v1/console/locks", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);

    // CS2a: the chapters of the books of the teacher's subjects (the admin: every book).
    const stages = await app.db.query(
      "select id, title, ordinal from stages where id in (select stages_read_by($1)) order by ordinal, id",
      [id.userId],
    );
    const stageIds = stages.rows.map((r) => r.id as string);

    const sp: unknown[] = [];
    const reach = sectionFilter(scope, "read", "p.section_id", sp);
    const students = await app.db.query(
      `select p.id as user_id, p.student_id, p.full_name, p.section_id
         from profiles p
        where p.student_id is not null and p.deleted_at is null and ${reach}
        order by p.student_id`,
      sp,
    );

    // Resolved state per cell, from is_stage_unlocked() -- the same authority
    // the student app reads. The console must not compute its own answer.
    const cells = await app.db.query(
      `select p.id as user_id, s.id as stage_id,
              is_stage_unlocked(p.id, s.id) as unlocked,
              coalesce(sp.mastery, 0) as mastery,
              sl.state as override, sl.reason, sl.created_at as set_at,
              actor.full_name as set_by
         from profiles p
         cross join stages s
         left join stage_progress sp on sp.user_id = p.id and sp.stage_id = s.id
         left join stage_locks sl
                on sl.scope = 'user' and sl.scope_user_id = p.id and sl.stage_id = s.id
         left join profiles actor on actor.id = sl.actor_id
        where p.student_id is not null and p.deleted_at is null and ${reach}
          and s.id = any($${sp.length + 1}::text[])`,
      [...sp, stageIds],
    );

    const secp: unknown[] = [];
    const sections = await app.db.query(
      `select id, code, term from sections where ${sectionFilter(scope, "read", "id", secp)} order by code`,
      secp,
    );

    const lp: unknown[] = [];
    const scopeLocks = await app.db.query(
      `select sl.id, sl.scope, sl.scope_section_id, sec.code as section_code, sl.stage_id,
              sl.state, sl.reason, sl.unlock_at, sl.lock_at, sl.created_at,
              actor.full_name as set_by
         from stage_locks sl
         left join sections sec on sec.id = sl.scope_section_id
         left join profiles actor on actor.id = sl.actor_id
        where sl.scope in ('global', 'section') and sl.state <> 'auto'
          and (sl.scope = 'global' or ${sectionFilter(scope, "read", "sl.scope_section_id", lp)})
        order by sl.stage_id, sl.scope, sec.code`,
      lp,
    );

    const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

    return reply.send({
      stages: stages.rows.map((s) => ({ id: s.id, title: s.title, ordinal: Number(s.ordinal) })),
      students: students.rows.map((s) => ({
        userId: s.user_id,
        studentId: s.student_id,
        fullName: s.full_name,
        sectionId: s.section_id,
        // The class is read-only to this viewer (ended, or another teacher's): the cells are shown, not changeable.
        readOnly: !scope.writes(s.section_id as string | null),
      })),
      cells: cells.rows.map((c) => {
        // null means "auto" -- the curriculum policy decides.
        const override = c.override === "auto" ? null : (c.override ?? null);
        return {
          userId: c.user_id,
          stageId: c.stage_id,
          unlocked: c.unlocked,
          mastery: Number(c.mastery),
          override,
          reason: override ? c.reason : null,
          // A staff account with no profile row still set it; say so rather
          // than leave the "who" blank.
          setBy: override ? (c.set_by ?? "a staff account") : null,
          setAt: override ? iso(c.set_at) : null,
        };
      }),
      sections: sections.rows.map((s) => ({ id: s.id, code: s.code, term: s.term, held: scope.writes(s.id as string) })),
      scopeLocks: scopeLocks.rows.map((l) => ({
        id: l.id,
        scope: l.scope,
        sectionId: l.scope_section_id,
        sectionCode: l.section_code,
        stageId: l.stage_id,
        state: l.state,
        reason: l.reason,
        unlockAt: iso(l.unlock_at),
        lockAt: iso(l.lock_at),
        setBy: l.set_by ?? "a staff account",
        setAt: iso(l.created_at),
      })),
    });
  });

  /* ----------------------------------------------------------
   * One override, written. Shared by the single-cell and the bulk route so
   * the two can never disagree about what "auto" or "a repeat toggle" means.
   * -------------------------------------------------------- */
  interface LockWrite {
    scope: "global" | "section" | "user";
    stageId: string;
    state: "locked" | "unlocked" | "auto";
    userId?: string | undefined;
    sectionId?: string | undefined;
    reason: string;
    unlockAt?: string | undefined;
    lockAt?: string | undefined;
  }

  async function writeLock(
    client: PoolClient,
    b: LockWrite,
    actorId: string,
    audit: Record<string, unknown>,
  ): Promise<void> {
    if (b.state === "auto") {
      // "auto" means: stop overriding, let the curriculum decide. Delete the
      // row rather than storing a no-op.
      await client.query(
        `delete from stage_locks
          where scope = $1 and stage_id = $2
            and coalesce(scope_user_id::text, '') = coalesce($3::text, '')
            and coalesce(scope_section_id::text, '') = coalesce($4::text, '')`,
        [b.scope, b.stageId, b.userId ?? null, b.sectionId ?? null],
      );
    } else {
      await client.query(
        `insert into stage_locks
           (scope, scope_user_id, scope_section_id, stage_id, state, unlock_at, lock_at, reason, actor_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict do nothing`,
        [
          b.scope, b.userId ?? null, b.sectionId ?? null, b.stageId, b.state,
          b.unlockAt ?? null, b.lockAt ?? null, b.reason, actorId,
        ],
      );
      // A repeat toggle should update, not silently no-op.
      await client.query(
        `update stage_locks
            set state = $5, unlock_at = $6, lock_at = $7, reason = $8,
                actor_id = $9, created_at = now()
          where scope = $1 and stage_id = $4
            and coalesce(scope_user_id::text, '') = coalesce($2::text, '')
            and coalesce(scope_section_id::text, '') = coalesce($3::text, '')`,
        [
          b.scope, b.userId ?? null, b.sectionId ?? null, b.stageId, b.state,
          b.unlockAt ?? null, b.lockAt ?? null, b.reason, actorId,
        ],
      );
    }

    await client.query(
      `insert into audit_log (actor_id, action, target_type, target_id, payload)
       values ($1, 'lock.set', 'stage', $2, $3)`,
      [actorId, b.stageId, JSON.stringify(audit)],
    );
  }

  /* ----------------------------------------------------------
   * POST /api/v1/console/locks
   * -------------------------------------------------------- */
  const LockBody = z.object({
    // "mine" is "All my classes" (T2): a section lock for each class the actor holds and has not ended.
    scope: z.enum(["global", "section", "user", "mine"]),
    stageId: z.string().regex(/^\d{2}$/),
    state: z.enum(["locked", "unlocked", "auto"]),
    userId: z.string().uuid().optional(),
    sectionId: z.string().uuid().optional(),
    // Not optional. INV-22 requires it, and a toggle nobody can explain in
    // December is worse than no toggle.
    reason: z.string().trim().min(3).max(500),
    unlockAt: z.string().datetime().optional(),
    lockAt: z.string().datetime().optional(),
  });

  app.post("/api/v1/console/locks", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);

    const body = LockBody.safeParse(req.body);
    if (!body.success) {
      throw errors.badRequest(
        "A lock needs a scope, a stage, a state, and a reason of at least 3 characters.",
      );
    }
    const b = body.data;
    await assertReadsStage(app.db, id.userId, b.stageId); // CS2a: a chapter of the teacher's subjects' books

    // T2 (instructor, 9 Oct 2026): each teacher has their own set of locks. A lock for EVERYONE would
    // reach other teachers' students, so none is written any more: "All my classes" is a section lock
    // for each class held. A legacy global lock still stands; only the admin removes one.
    if (b.scope === "global" && !(b.state === "auto" && scope.admin)) {
      throw errors.forbidden(
        b.state === "auto"
          ? "Only the admin removes a lock that was set for everyone."
          : "A lock for everyone is not set any more. Use All my classes, or one class or student.",
      );
    }
    if (b.scope === "mine") {
      if (scope.writeIds.length === 0) throw errors.forbidden("You hold no class that is running, so there is nothing to lock.");
      await withTransaction(app.db, async (client) => {
        for (const sectionId of scope.writeIds) {
          const one: LockWrite = { scope: "section", sectionId, stageId: b.stageId, state: b.state, reason: b.reason,
            ...(b.unlockAt ? { unlockAt: b.unlockAt } : {}), ...(b.lockAt ? { lockAt: b.lockAt } : {}) };
          await writeLock(client, one, id.userId, { ...one, allMyClasses: scope.writeIds.length });
        }
      });
      return reply.send({ ok: true, classes: scope.writeIds.length });
    }

    if (b.scope === "user" && !b.userId) throw errors.badRequest("A user-scope lock needs a userId.");
    if (b.scope === "section" && !b.sectionId) {
      throw errors.badRequest("A section-scope lock needs a sectionId.");
    }
    // The table's lock_window_ordered check would refuse this too -- as a 500
    // with nothing a teacher can act on. Say it in words first.
    if (b.unlockAt && b.lockAt && Date.parse(b.lockAt) <= Date.parse(b.unlockAt)) {
      throw errors.badRequest("The window has to close after it opens.");
    }
    // A foreign-key violation would surface as a 500 nobody can act on.
    if (b.scope === "user") {
      const { rows } = await app.db.query(
        "select 1 from profiles where id = $1 and student_id is not null and deleted_at is null",
        [b.userId],
      );
      if (rows.length === 0) throw errors.badRequest("That student is not on the roster. Nothing was changed.");
      await assertWritesUser(app.db, scope, b.userId!);
    }
    if (b.scope === "section") {
      const { rows } = await app.db.query("select 1 from sections where id = $1", [b.sectionId]);
      if (rows.length === 0) throw errors.badRequest("That section does not exist. Nothing was changed.");
      assertWritesSection(scope, b.sectionId!);
    }

    await withTransaction(app.db, (client) => writeLock(client, { ...b, scope: b.scope as LockWrite["scope"] }, id.userId, b));

    return reply.send({ ok: true });
  });

  /* ----------------------------------------------------------
   * POST /api/v1/console/locks/bulk
   *
   * Shift-click bulk (PAGE-SPECS.md §/console/locks). One reason for every
   * cell, ONE transaction -- half a bulk change is worse than none, because
   * nobody can tell afterwards which half landed -- and one audit row per
   * cell, so `/audit` still answers "who opened stage 06 for Juan" without
   * anyone having to know a bulk change was involved.
   * -------------------------------------------------------- */
  const BulkBody = z.object({
    state: z.enum(["locked", "unlocked", "auto"]),
    reason: z.string().trim().min(3).max(500),
    cells: z
      .array(z.object({ userId: z.string().uuid(), stageId: z.string().regex(/^\d{2}$/) }))
      .min(1)
      .max(5000),
  });

  app.post("/api/v1/console/locks/bulk", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);

    const body = BulkBody.safeParse(req.body);
    if (!body.success) {
      throw errors.badRequest(
        "A bulk change needs a state, at least one cell, and a reason of at least 3 characters.",
      );
    }
    const b = body.data;
    for (const s of new Set(b.cells.map((c) => c.stageId))) await assertReadsStage(app.db, id.userId, s); // CS2a

    const userIds = [...new Set(b.cells.map((c) => c.userId))];
    const known = await app.db.query<{ id: string; section_id: string | null }>(
      `select id, section_id::text as section_id from profiles
        where id = any($1::uuid[]) and student_id is not null and deleted_at is null`,
      [userIds],
    );
    const missing = userIds.length - known.rows.length;
    if (missing > 0) {
      throw errors.badRequest(
        `${missing} of those students ${missing === 1 ? "is" : "are"} not on the roster. Nothing was changed.`,
      );
    }
    // T2: one student outside the reach refuses the whole batch, and says nothing about who.
    if (known.rows.some((r) => !scope.reads(r.section_id))) throw errors.notFound("No such student. Nothing was changed.");
    if (known.rows.some((r) => !scope.writes(r.section_id))) {
      throw errors.forbidden("One of those students is in a class you can read and not change. Nothing was changed.");
    }

    const count = b.cells.length;
    await withTransaction(app.db, async (client) => {
      for (const c of b.cells) {
        const one: LockWrite = {
          scope: "user", userId: c.userId, stageId: c.stageId, state: b.state, reason: b.reason,
        };
        await writeLock(client, one, id.userId, { ...one, bulk: count });
      }
    });

    return reply.send({ ok: true, count });
  });

  /* ----------------------------------------------------------
   * GET /api/v1/console/students/:userId
   *
   * The page the instructor will use most: every attempt, and the EXACT
   * variant the student saw, regenerated from their stored seed.
   * -------------------------------------------------------- */
  app.get("/api/v1/console/students/:userId", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    const userId = (req.params as { userId: string }).userId;
    // T2: a student outside the classes this teacher reads is not found, whoever they are.
    await assertReadsUser(app.db, scope, userId);

    // A student is a profile with a student ID. Staff profiles are not records
    // this page can show. The section is the directory's, as on the roster, so
    // the two pages never disagree about where a student is.
    const profile = await app.db.query(
      `select p.id, p.student_id, p.full_name, p.deleted_at,
              coalesce(d.section_id, p.section_id) as section_id, s.code as section_code,
              d.claimed_at
         from profiles p
         left join student_directory d on d.student_id = p.student_id
         left join sections s on s.id = coalesce(d.section_id, p.section_id)
        where p.id = $1 and p.student_id is not null`,
      [userId],
    );
    if (profile.rows.length === 0) throw errors.notFound("No such student.");
    const secp: unknown[] = [];
    const sections = await app.db.query(
      `select id, code, term from sections where ${sectionFilter(scope, "read", "id", secp)} order by code`,
      secp,
    );

    const attempts = await app.db.query(
      `select a.id, a.attempt_no, a.status, a.score, a.max_score,
              a.started_at, a.submitted_at, a.engine_version,
              s.title as assessment_title, b.scope,
              -- Times the student left the paper (ruling 3, 30 Sep 2026).
              (select count(*)::int from attempt_events e
                where e.attempt_id = a.id and e.kind in ('left_fullscreen', 'left_page', 'closed', 'lost_focus')) as leaves
         from attempts a
         join assessments s on s.id = a.assessment_id
         join blueprints  b on b.id = s.blueprint_id
        where a.user_id = $1
          -- Graded work only: a moon's journey is practice (WEB-REVAMP 3.7a),
          -- never graded, and a student sits dozens of them.
          and b.scope <> 'objective'
        order by a.started_at desc`,
      [userId],
    );

    const progress = await app.db.query(
      `select stage_id, mastery, best_score, attempts, last_seen_at
         from stage_progress where user_id = $1 order by stage_id`,
      [userId],
    );

    /*
     * Moon mastery (instructor, 30 Sep 2026): every gradeable, published stage
     * with moons, each moon as the map counts it. `moon_correct()` and
     * `moon_mastered()` are the one definition (WEB-REVAMP 3.7a), the same the
     * lock reads, so the record, the map and the lock cannot disagree.
     */
    const moonRows = await app.db.query<{
      stage_id: string; title: string; id: string; description: string;
      correct: number; mastered: boolean; questions: number;
    }>(
      `select s.id as stage_id, s.title, o.id, o.description,
              moon_correct($1, o.id) as correct, moon_mastered($1, o.id) as mastered,
              (select count(distinct i.family_id)::int from items i
                where i.objective_id = o.id and i.status = 'live') as questions
         from stages s join live_objectives o on o.stage_id = s.id
        where s.gradeable and s.published
          and s.id in (select stages_read_by($1)) -- CS2a: the book this student's class takes
        order by s.ordinal, s.id,
                 split_part(o.id, '.', 1), nullif(split_part(o.id, '.', 2), '')::int`,
      [userId],
    );
    const moons: Array<{
      stageId: string; title: string; mastered: number; total: number;
      objectives: Array<{ id: string; description: string; correct: number; mastered: boolean; questions: number }>;
    }> = [];
    for (const r of moonRows.rows) {
      let stage = moons[moons.length - 1];
      if (!stage || stage.stageId !== r.stage_id) {
        stage = { stageId: r.stage_id, title: r.title, mastered: 0, total: 0, objectives: [] };
        moons.push(stage);
      }
      const mastered = r.mastered === true;
      stage.objectives.push({
        id: r.id, description: r.description, correct: Number(r.correct), mastered, questions: Number(r.questions),
      });
      stage.total += 1;
      if (mastered) stage.mastered += 1;
    }

    const face = (await avatarsFor(app.db, profileStorage, id.userId, [profile.rows[0].id as string])).get(profile.rows[0].id as string);
    const pic = await app.db.query("select avatar_removed_at from profiles where id = $1", [userId]);
    return reply.send({
      moons,
      student: {
        avatar: face,
        // Set when a teacher or the admin removed the picture and the student has not set a new one.
        pictureRemovedAt: pic.rows[0]?.avatar_removed_at ?? null,
        userId: profile.rows[0].id,
        studentId: profile.rows[0].student_id,
        fullName: profile.rows[0].full_name,
        sectionId: profile.rows[0].section_id,
        sectionCode: profile.rows[0].section_code,
        claimedAt: profile.rows[0].claimed_at,
        deactivated: profile.rows[0].deleted_at !== null,
        // False: the class is read-only to this actor (ended, or another teacher's). The page disables
        // its write controls; the routes refuse them regardless.
        canWrite: scope.writes(profile.rows[0].section_id as string | null),
      },
      // For the record's "Move to section…", the same list the roster reads.
      sections: sections.rows.map((s) => ({ id: s.id, code: s.code, term: s.term, held: scope.writes(s.id as string) })),
      attempts: attempts.rows.map((a) => ({
        attemptId: a.id,
        attemptNo: Number(a.attempt_no),
        status: a.status,
        score: a.score === null ? null : Number(a.score),
        maxScore: a.max_score === null ? null : Number(a.max_score),
        startedAt: a.started_at,
        submittedAt: a.submitted_at,
        engineVersion: a.engine_version,
        assessmentTitle: a.assessment_title,
        scope: a.scope,
        leaves: Number(a.leaves),
      })),
      progress: progress.rows.map((p) => ({
        stageId: p.stage_id,
        mastery: Number(p.mastery),
        bestScore: p.best_score === null ? null : Number(p.best_score),
        attempts: Number(p.attempts),
        lastSeenAt: p.last_seen_at,
      })),
    });
  });

  /* ----------------------------------------------------------
   * GET /api/v1/console/attempts/:attemptId
   *
   * Regenerate the exact paper from the stored seed. This is why the seed is
   * stored at all: months later, from `seed` plus `engine_version`, the paper
   * the student actually sat is reconstructed byte for byte.
   *
   * The key comes back for EVERY status, to staff only. The console withholds
   * it on a paper that was never handed in, render-side (`showsKey()`,
   * instructor 27 and 29 Sep 2026); the API-side option was offered and not
   * chosen.
   * -------------------------------------------------------- */
  app.get("/api/v1/console/attempts/:attemptId", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    const attemptId = (req.params as { attemptId: string }).attemptId;
    // A malformed id is "no such attempt", not a 500 that invites a retry.
    if (!z.string().uuid().safeParse(attemptId).success) throw errors.notFound("No such attempt.");
    // T2: an attempt of a student outside this teacher's classes is not found.
    await assertReadsUser(app.db, scope, await attemptOwner(app.db, attemptId), "No such attempt.");

    const attempt = await loadAttempt(app.db, attemptId);
    if (!attempt) throw errors.notFound("No such attempt.");

    // Whose paper, which assessment, when (instructor, 29 Sep 2026): the page is
    // addressable, so it must say this without the record around it.
    const about = await app.db.query(
      `select a.started_at, a.submitted_at, a.score, a.max_score,
              s.title as assessment_title, p.id as user_id, p.student_id, p.full_name
         from attempts a
         join assessments s on s.id = a.assessment_id
         join profiles    p on p.id = a.user_id
        where a.id = $1`,
      [attemptId],
    );
    const meta = about.rows[0];

    const items = await loadResolvedPaper(
      app.db,
      attempt.attemptId,
      attempt.seed,
      attempt.engineVersion,
    );

    const responses = await app.db.query(
      "select ordinal, raw_answer, is_correct, points, time_ms, answered_at from responses where attempt_id = $1",
      [attemptId],
    );
    const byOrdinal = new Map(responses.rows.map((r) => [Number(r.ordinal), r]));

    // The sitting (ruling 3, 30 Sep 2026): every leave and return, in order.
    const events = await app.db.query(
      "select kind, at from attempt_events where attempt_id = $1 order by at, id",
      [attemptId],
    );

    return reply.send({
      attemptId,
      status: attempt.status,
      engineVersion: attempt.engineVersion,
      student: { userId: meta.user_id, studentId: meta.student_id, fullName: meta.full_name },
      assessmentTitle: meta.assessment_title,
      scope: attempt.blueprintScope,
      attemptNo: attempt.attemptNo,
      startedAt: meta.started_at,
      submittedAt: meta.submitted_at,
      score: meta.score === null ? null : Number(meta.score),
      maxScore: meta.max_score === null ? null : Number(meta.max_score),
      events: events.rows.map((e) => ({ kind: e.kind as string, at: e.at as string })),
      // Staff see the key. That is the whole point of the drill-down, and
      // `ai_after_submit` grants staff the same read at the database level.
      items: items.map((i) => {
        const r = byOrdinal.get(i.ordinal);
        return {
          ordinal: i.ordinal,
          type: i.type,
          stageId: i.stageId,
          objectiveId: i.objectiveId,
          stem: i.stem,
          options: i.options,
          resolvedParams: i.resolvedParams,
          correctValue: i.correctValue,
          rationale: i.rationale,
          // TEXT, never the stored object ({ index } | { value } | { order }): see answerText().
          studentAnswer: r ? answerText(r.raw_answer, i.options) : null,
          isCorrect: r ? r.is_correct : null,
          timeMs: r?.time_ms ?? null,
        };
      }),
    });
  });

  // GET /api/v1/console/content moved to routes/content.ts (28 Sep 2026),
  // beside the block editor and summary review it now serves.

  /* ----------------------------------------------------------
   * GET /api/v1/console/audit       -- the page: 100 at a time, newest first
   * GET /api/v1/console/audit.csv   -- every match, the same filters
   *
   * Filters run here over the whole log, and `before` extends it backwards
   * (instructor, 28 Sep 2026). Until then this returned the newest 100, 500
   * at most, and nothing older: the evidence for an October dispute had left
   * the page by December. `audit/log.ts` writes each entry's sentence, so the
   * page and the file cannot disagree.
   * -------------------------------------------------------- */
  function auditQuery(raw: unknown): AuditQuery {
    const parsed = AuditQuery.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      throw errors.badRequest(
        field ? `The ${String(field)} filter is not valid: ${issue.message}` : (issue?.message ?? "That filter is not valid."),
      );
    }
    return parsed.data;
  }

  app.get("/api/v1/console/audit", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    return reply.send(await loadAuditPage(app.db, auditQuery(req.query), await staffScope(app.db, id)));
  });

  app.get("/api/v1/console/audit.csv", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const { entries, total } = await loadAuditExport(app.db, auditQuery(req.query), await staffScope(app.db, id));
    if (total > AUDIT_EXPORT_MAX) {
      throw errors.badRequest(
        `${total.toLocaleString("en-US")} entries match, and an export holds ${AUDIT_EXPORT_MAX.toLocaleString("en-US")} at most. Narrow the dates and export again.`,
      );
    }
    const day = new Date().toISOString().slice(0, 10);
    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", `attachment; filename="octa-audit-${day}.csv"`)
      .send(toAuditCsv(entries));
  });

  /* ----------------------------------------------------------
   * GET /api/v1/console/audit/system  -- the invariant suite
   * -------------------------------------------------------- */
  app.get("/api/v1/console/audit/system", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);

    const ranAt = new Date();
    const started = performance.now();
    const { rows } = await app.db.query<InvariantRow>(
      "select id, name, severity, offending_count, sample from run_invariants() order by id",
    );
    const tookMs = Math.round(performance.now() - started);

    // A bank-health check is a notice only when the table it reads is truly
    // empty (instructor ruling, 28 Sep 2026). Before, INV-18/27/28/29 were
    // notices whenever they had offenders, "the Prelim has 0 of 40 live items"
    // included. `audit/invariants.ts` holds the rule and the reasons.
    const { rows: [e] } = await app.db.query<{ items: boolean; blocks: boolean; objectives: boolean }>(
      `select not exists (select 1 from items)          as items,
              not exists (select 1 from content_blocks) as blocks,
              not exists (select 1 from objectives)     as objectives`,
    );
    const results = rows.map((r) =>
      presentInvariant(r, { items: e!.items, contentBlocks: e!.blocks, objectives: e!.objectives }),
    );

    // The nightly record, written by pg_cron's run_invariants_nightly() where
    // pg_cron exists (Supabase; never a local database). Read-only.
    const { rows: runRows } = await app.db.query<{
      id: string; started_at: Date; finished_at: Date | null; triggered_by: string; results: unknown;
    }>(
      `select id::text as id, started_at, finished_at, triggered_by, results
         from audit_runs order by started_at desc, id desc limit 14`,
    );

    return reply.send({
      results,
      failing: results.filter((r) => r.severity === "fail" && r.offendingCount > 0).length,
      ranAt: ranAt.toISOString(),
      tookMs,
      runs: runRows.map((r) => ({
        id: r.id,
        startedAt: r.started_at.toISOString(),
        finishedAt: r.finished_at ? r.finished_at.toISOString() : null,
        triggeredBy: r.triggered_by,
        ...summariseRun(r.results),
      })),
    } satisfies SystemAudit);
  });

  /* ----------------------------------------------------------
   * GET /api/v1/console/gradebook      -- the page
   * GET /api/v1/console/gradebook.csv  -- the export
   *
   * Both come from ONE computation (`gradebook/compute.ts`), so the page and
   * the file a teacher hands the registrar cannot disagree.
   * -------------------------------------------------------- */
  app.get("/api/v1/console/gradebook", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    return reply.send(computeGradebook(await loadGradebookInput(app.db, scope)));
  });

  app.get("/api/v1/console/gradebook.csv", async (req, reply) => {
    const id = await identityFrom(req, env);
    requireStaff(id);
    const scope = await staffScope(app.db, id);
    const csv = toCsv(computeGradebook(await loadGradebookInput(app.db, scope)));
    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="octa-gradebook.csv"')
      .send(csv);
  });
}
