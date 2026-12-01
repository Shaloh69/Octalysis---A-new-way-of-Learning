// scratch: the 'moon' paper in the engine (docs/GRADED-MOONS-PLAN.md).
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

patch("services/api/src/repo/engine-repo.ts", [
  [`readonly blueprintScope: "stage" | "final" | "objective";`, `readonly blueprintScope: "stage" | "final" | "objective" | "moon";`],

  // ---- the attempt limit applies to a moon CHECK; only the journey is unlimited
  [
    `    // A moon's journey is practice (WEB-REVAMP 3.7a, decided 30 Sep 2026): it
    // may be sat as often as the student likes, so the limit is not applied.
    const used = existing.rows.length;`,
    `    // A moon's journey is practice (WEB-REVAMP 3.7a, decided 30 Sep 2026): it
    // may be sat as often as the student likes, so the limit is not applied. A moon's
    // CHECK is a paper (docs/GRADED-MOONS-PLAN.md): the limit applies, as a stage check's.
    const used = existing.rows.length;`,
  ],

  // ---- the pool and the length: a moon check, like a journey, takes every live question its moon has
  [
    `    const pool = await loadLivePool(
      db,
      blueprint.scope === "objective" && blueprint.objectiveId
        ? { objectiveId: blueprint.objectiveId }`,
    `    const ofOneMoon = (blueprint.scope === "objective" || blueprint.scope === "moon") && !!blueprint.objectiveId;
    const pool = await loadLivePool(
      db,
      ofOneMoon
        ? { objectiveId: blueprint.objectiveId! }`,
  ],
  [
    `    if (blueprint.scope === "objective" && pool.length === 0) {
      // Fail-closed (3.7a): a moon with no live question has nothing to practise.
      throw errors.conflict("This moon has no questions yet.");
    }
    const effective: Blueprint =
      blueprint.scope === "objective" ? { ...blueprint, totalItems: pool.length } : blueprint;`,
    `    if (ofOneMoon && pool.length === 0) {
      // Fail-closed (3.7a): a moon with no live question has nothing to practise or to sit.
      throw errors.conflict("This moon has no questions yet.");
    }
    const effective: Blueprint = ofOneMoon ? { ...blueprint, totalItems: pool.length } : blueprint;`,
  ],

  // ---- one creator for the journey and the check
  [
    `export async function ensureJourney(
  db: Db,
  opts: { objectiveId: string; stageId: string; liveQuestions: number; saltSecret: string },
): Promise<string> {
  return withTransaction(db, async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [
      \`journey:\${opts.objectiveId}\`,
    ]);
    const have = await client.query(
      \`select a.id from assessments a join blueprints b on b.id = a.blueprint_id
        where b.scope = 'objective' and b.objective_id = $1
        order by a.created_at limit 1\`,
      [opts.objectiveId],
    );
    if (have.rows[0]) return have.rows[0].id as string;

    // total_items is the count when the journey was created, for the record.
    // Start takes every live question the moon has at that moment.
    const bp = await client.query(
      \`insert into blueprints (name, scope, stage_id, objective_id, total_items, constraints)
       values ($1, 'objective', $2, $3, $4, '{}'::jsonb)
       on conflict (objective_id) where scope = 'objective' do update set name = excluded.name
       returning id\`,
      [\`Moon \${opts.objectiveId} journey\`, opts.stageId, opts.objectiveId, Math.max(1, opts.liveQuestions)],
    );
    const { rows } = await client.query(
      \`insert into assessments (blueprint_id, section_id, title)
       values ($1, null, $2) returning id\`,
      [bp.rows[0].id, \`Moon \${opts.objectiveId} journey\`],
    );`,
    `export async function ensureJourney(
  db: Db,
  opts: { objectiveId: string; stageId: string; liveQuestions: number; saltSecret: string },
): Promise<string> {
  return ensureMoonPaper(db, "objective", opts);
}

/**
 * A moon's CHECK (docs/GRADED-MOONS-PLAN.md, ruled 8 Oct 2026): the graded paper on
 * one moon, scope 'moon'. Created the same way and for the same reasons as a
 * journey (lazily, with a minted salt, one per moon, an advisory lock), and it takes
 * every live question the moon has at Start. It differs in being a PAPER: five
 * attempts, the best counts, sat behind the start prompt, and it reaches the
 * gradebook as one more quiz. It creates no attempt.
 */
export async function ensureMoonCheck(
  db: Db,
  opts: { objectiveId: string; stageId: string; liveQuestions: number; saltSecret: string },
): Promise<string> {
  return ensureMoonPaper(db, "moon", opts);
}

async function ensureMoonPaper(
  db: Db,
  scope: "objective" | "moon",
  opts: { objectiveId: string; stageId: string; liveQuestions: number; saltSecret: string },
): Promise<string> {
  const title = \`Moon \${opts.objectiveId} \${scope === "moon" ? "check" : "journey"}\`;
  return withTransaction(db, async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [
      \`\${scope === "moon" ? "moon-check" : "journey"}:\${opts.objectiveId}\`,
    ]);
    const have = await client.query(
      \`select a.id from assessments a join blueprints b on b.id = a.blueprint_id
        where b.scope = $2 and b.objective_id = $1
        order by a.created_at limit 1\`,
      [opts.objectiveId, scope],
    );
    if (have.rows[0]) return have.rows[0].id as string;

    // total_items is the count when the paper was created, for the record.
    // Start takes every live question the moon has at that moment.
    const bp = await client.query(
      \`insert into blueprints (name, scope, stage_id, objective_id, total_items, constraints)
       values ($1, $5, $2, $3, $4, '{}'::jsonb)
       on conflict (objective_id) where scope = $5 do update set name = excluded.name
       returning id\`,
      [title, opts.stageId, opts.objectiveId, Math.max(1, opts.liveQuestions), scope],
    );
    const { rows } = await client.query(
      \`insert into assessments (blueprint_id, section_id, title)
       values ($1, null, $2) returning id\`,
      [bp.rows[0].id, title],
    );`,
  ],
]);
console.log("engine ok");
