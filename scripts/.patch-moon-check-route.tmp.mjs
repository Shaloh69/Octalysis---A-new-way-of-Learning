// scratch: POST /objectives/:id/check, and its contract.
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

patch("packages/contracts/src/index.ts", [
  [
    `/* ============================================================
 * Profiles (PROFILES, 8 Oct 2026): a page and a picture for every account.`,
    `/* ============================================================
 * Graded moons (docs/GRADED-MOONS-PLAN.md, ruled 8 Oct 2026).
 *
 * A graded moon is sat as a paper, a "moon check". This is the answer to asking
 * for one: the assessment to open (the student app opens it on the same check
 * route as a stage check, behind its start prompt) and where the student stands.
 * Asking creates the paper if it did not exist; it never starts an attempt.
 * ========================================================== */
export const MoonCheck = z.object({
  objectiveId: z.string(),
  assessmentId: z.string().uuid(),
  title: z.string(),
  /** Sittings allowed, as a stage check's (instructor ruling 9 Sep 2026). */
  attemptsAllowed: z.number().int().positive(),
  attemptsUsed: z.number().int().min(0),
  /** The best submitted sitting as a share of its maximum, 0 to 1; null before any. */
  best: z.number().min(0).max(1).nullable(),
  /** A sitting is open (Start resumes it, behind the prompt). */
  inProgress: z.boolean(),
});
export type MoonCheck = z.infer<typeof MoonCheck>;

/* ============================================================
 * Profiles (PROFILES, 8 Oct 2026): a page and a picture for every account.`,
  ],
]);

patch("services/api/src/routes/journeys.ts", [
  [
    `import { ensureJourney, loadRecordedAnswers, startAttempt } from "../repo/engine-repo.js";`,
    `import { ensureJourney, ensureMoonCheck, loadRecordedAnswers, startAttempt } from "../repo/engine-repo.js";
import type { MoonCheck } from "@octa/contracts";`,
  ],
  [
    `export function registerJourneyRoutes(app: FastifyInstance, env: Env): void {`,
    `export function registerJourneyRoutes(app: FastifyInstance, env: Env): void {
  /*
   * POST /api/v1/objectives/:id/check — a GRADED moon's paper (docs/GRADED-MOONS-PLAN.md).
   *
   * Returns the assessment to open and where this student stands. It creates the
   * paper (once per moon) but NEVER an attempt: under hard rule 9 nothing of a paper
   * exists until the student presses Start, which is the ordinary POST /attempts on
   * the returned assessment id. A moon that is not graded has no check (409: practise
   * it); the lock is the database's (hard rule 4), asked here as a journey asks it.
   */
  app.post(
    "/api/v1/objectives/:id/check",
    { config: { rateLimit: { max: 20 * app.limitScale, timeWindow: "1 minute" } } },
    async (req, reply): Promise<MoonCheck> => {
      const id = await identityFrom(req, env);
      const parsed = ObjectiveId.safeParse((req.params as { id: string }).id);
      if (!parsed.success) throw errors.notFound("That moon does not exist.");
      const objectiveId = parsed.data;
      if (!id.studentId) throw errors.forbidden("Your account is not linked to a student ID.");

      const { rows } = await app.db.query<{
        stage_id: string; published: boolean; graded: boolean; unlocked: boolean; live: number;
      }>(
        \`select o.stage_id, s.published, o.graded, is_stage_unlocked($1, o.stage_id) as unlocked,
                (select count(*)::int from items i
                  where i.objective_id = o.id and i.status = 'live') as live
           from live_objectives o join stages s on s.id = o.stage_id
          where o.id = $2\`,
        [id.userId, objectiveId],
      );
      const moon = rows[0];
      if (!moon || !moon.published) throw errors.notFound("That moon does not exist.");
      if (!moon.graded) throw errors.conflict("This moon is not graded. Practise it from its journey.");
      if (!moon.unlocked) throw errors.forbidden("This moon's planet is locked.");
      if (moon.live === 0) throw errors.conflict("This moon has no questions yet.");

      const assessmentId = await ensureMoonCheck(app.db, {
        objectiveId,
        stageId: moon.stage_id,
        liveQuestions: moon.live,
        saltSecret: env.EXAM_SALT_SECRET,
      });
      const { rows: s } = await app.db.query(
        \`select a.title, a.attempts_allowed,
                (select count(*)::int from attempts t where t.assessment_id = a.id and t.user_id = $2) as used,
                (select max(t.score / t.max_score) from attempts t
                  where t.assessment_id = a.id and t.user_id = $2 and t.status = 'submitted' and t.max_score > 0) as best,
                exists (select 1 from attempts t where t.assessment_id = a.id and t.user_id = $2
                           and t.status = 'in_progress') as in_progress
           from assessments a where a.id = $1\`,
        [assessmentId, id.userId],
      );
      const r = s[0]!;
      return reply.send({
        objectiveId,
        assessmentId,
        title: r.title as string,
        attemptsAllowed: Number(r.attempts_allowed),
        attemptsUsed: Number(r.used),
        best: r.best === null ? null : Number(r.best),
        inProgress: r.in_progress === true,
      });
    },
  );
`,
  ],
]);
console.log("route ok");
