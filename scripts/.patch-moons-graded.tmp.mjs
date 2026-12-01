// scratch: `graded` through the Studio's moons: draft, pending change, hash, Publish and its result.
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
    `export const MoonAddBody = z.object(MoonFields).strict();`,
    `/**
 * Whether a moon is GRADED (docs/GRADED-MOONS-PLAN.md): sat as a check that counts as one more quiz.
 * A new moon is graded unless it says otherwise; on an edit, absent means "leave it as it is".
 */
export const MoonAddBody = z.object({ ...MoonFields, graded: z.boolean().default(true) }).strict();`,
  ],
  [
    `  z.object({ action: z.literal("edit"), version: z.number().int().min(0), ...MoonFields }).strict(),`,
    `  z.object({ action: z.literal("edit"), version: z.number().int().min(0), ...MoonFields, graded: z.boolean().optional() }).strict(),`,
  ],
  [
    `  competency: MoonCompetency.nullable(),
  version: z.number().int(),
  editedBy: z.string().nullable(),`,
    `  competency: MoonCompetency.nullable(),
  /** The switch this change sets; null: it leaves the switch as it is. */
  graded: z.boolean().nullable().default(null),
  version: z.number().int(),
  editedBy: z.string().nullable(),`,
  ],
  [
    `  competency: MoonCompetency.nullable(),
  /** Distinct live questions (families): what the journey is made of. */`,
    `  competency: MoonCompetency.nullable(),
  /** Sat as a graded check that counts toward the grade (its switch, as published). */
  graded: z.boolean().default(true),
  /** Distinct live questions (families): what the journey is made of. */`,
  ],
  [
    `  /** Minigames taken off the map by a retirement. */
  gamesRemoved: z.array(z.object({ id: z.string(), name: z.string() })),`,
    `  /** Minigames taken off the map by a retirement. */
  gamesRemoved: z.array(z.object({ id: z.string(), name: z.string() })),
  /**
   * Moons whose grading switch this publish flips, and how many students have ALREADY sat
   * that moon's check: the marks that start or stop counting in the gradebook. The sittings
   * themselves are never changed or removed.
   */
  grading: z.array(z.object({ id: z.string(), graded: z.boolean(), students: z.number().int().min(0) })).default([]),`,
  ],
]);

patch("services/api/src/moons.ts", [
  [
    `  competency: "read" | "trace" | "build" | null;
  questions: number;`,
    `  competency: "read" | "trace" | "build" | null;
  graded: boolean;
  questions: number;`,
  ],
  [
    `  p_competency: "read" | "trace" | "build" | null;
  p_version: number | null;`,
    `  p_competency: "read" | "trace" | "build" | null;
  p_graded: boolean | null;
  p_version: number | null;`,
  ],
  [
    `function fieldsHash(m: Pick<MoonRow, "status" | "description" | "bloom_level" | "level" | "competency">): string {
  return createHash("sha256")
    .update(canon({ status: m.status, description: m.description, bloom: m.bloom_level, level: m.level, competency: m.competency }))`,
    `function fieldsHash(m: Pick<MoonRow, "status" | "description" | "bloom_level" | "level" | "competency" | "graded">): string {
  return createHash("sha256")
    .update(canon({ status: m.status, description: m.description, bloom: m.bloom_level, level: m.level, competency: m.competency, graded: m.graded }))`,
  ],
  [
    `    \`select o.id, o.status, o.owner, o.description, o.bloom_level, o.level, o.competency,
            (select count(distinct i.family_id)::int from items i
              where i.objective_id = o.id and i.status = 'live') as questions,`,
    `    \`select o.id, o.status, o.owner, o.description, o.bloom_level, o.level, o.competency, o.graded,
            (select count(distinct i.family_id)::int from items i
              where i.objective_id = o.id and i.status = 'live') as questions,`,
  ],
  [
    `            e.level as p_level, e.competency as p_competency, e.version as p_version,`,
    `            e.level as p_level, e.competency as p_competency, e.graded as p_graded, e.version as p_version,`,
  ],
  [
    `      id: m.id, status: m.status, d: m.description, b: m.bloom_level, l: m.level, c: m.competency,
      p: m.p_action ? { a: m.p_action, d: m.p_description, b: m.p_bloom, l: m.p_level, c: m.p_competency, v: m.p_version } : null,`,
    `      id: m.id, status: m.status, d: m.description, b: m.bloom_level, l: m.level, c: m.competency, g: m.graded,
      p: m.p_action ? { a: m.p_action, d: m.p_description, b: m.p_bloom, l: m.p_level, c: m.p_competency, g: m.p_graded, v: m.p_version } : null,`,
  ],
  [
    `    competency: m.competency,
    questions: Number(m.questions),`,
    `    competency: m.competency,
    graded: m.graded !== false,
    questions: Number(m.questions),`,
  ],
  [
    `          competency: m.p_competency,
          version: Number(m.p_version),`,
    `          competency: m.p_competency,
          graded: m.p_graded,
          version: Number(m.p_version),`,
  ],
  [
    `    \`insert into objectives (id, stage_id, code, bloom_level, level, competency, description, status, owner)
     values ($1, $2, $1, $3, $4, $5, $6, 'draft', 'console')\`,
    [id, stageId, body.bloom, body.level, body.competency, body.description],
  );
  await audit(client, userId, "moon.add", stageId, { id, description: body.description, bloom: body.bloom, level: body.level, competency: body.competency });`,
    `    \`insert into objectives (id, stage_id, code, bloom_level, level, competency, description, status, owner, graded)
     values ($1, $2, $1, $3, $4, $5, $6, 'draft', 'console', $7)\`,
    [id, stageId, body.bloom, body.level, body.competency, body.description, body.graded],
  );
  await audit(client, userId, "moon.add", stageId, { id, description: body.description, bloom: body.bloom, level: body.level, competency: body.competency, graded: body.graded });`,
  ],
  [
    `  if (body.action === "edit") {
    const same = body.description === moon.description && body.bloom === moon.bloom_level
      && body.level === moon.level && body.competency === moon.competency;
    if (same) throw errors.conflict(\`That is already moon \${id} as it stands; there is nothing to change.\`);
    await client.query(
      \`insert into objective_edits (objective_id, action, description, bloom_level, level, competency, base_hash, version, edited_by, edited_at)
       values ($1, 'edit', $2, $3, $4, $5, $6, 1, $7, now())
       on conflict (objective_id) do update
         set action = 'edit', description = excluded.description, bloom_level = excluded.bloom_level,
             level = excluded.level, competency = excluded.competency,
             version = objective_edits.version + 1, edited_by = excluded.edited_by, edited_at = now()\`,
      [id, body.description, body.bloom, body.level, body.competency, fieldsHash(moon), userId],
    );
  } else {
    await client.query(
      \`insert into objective_edits (objective_id, action, description, bloom_level, level, competency, base_hash, version, edited_by, edited_at)
       values ($1, 'retire', null, null, null, null, $2, 1, $3, now())
       on conflict (objective_id) do update
         set action = 'retire', description = null, bloom_level = null, level = null, competency = null,`,
    `  if (body.action === "edit") {
    // The switch is stored only when it DIFFERS from the moon's: null says "leave it as it is".
    const graded = body.graded === undefined || body.graded === moon.graded ? null : body.graded;
    const same = body.description === moon.description && body.bloom === moon.bloom_level
      && body.level === moon.level && body.competency === moon.competency && graded === null;
    if (same) throw errors.conflict(\`That is already moon \${id} as it stands; there is nothing to change.\`);
    await client.query(
      \`insert into objective_edits (objective_id, action, description, bloom_level, level, competency, graded, base_hash, version, edited_by, edited_at)
       values ($1, 'edit', $2, $3, $4, $5, $8, $6, 1, $7, now())
       on conflict (objective_id) do update
         set action = 'edit', description = excluded.description, bloom_level = excluded.bloom_level,
             level = excluded.level, competency = excluded.competency, graded = excluded.graded,
             version = objective_edits.version + 1, edited_by = excluded.edited_by, edited_at = now()\`,
      [id, body.description, body.bloom, body.level, body.competency, fieldsHash(moon), userId, graded],
    );
  } else {
    await client.query(
      \`insert into objective_edits (objective_id, action, description, bloom_level, level, competency, graded, base_hash, version, edited_by, edited_at)
       values ($1, 'retire', null, null, null, null, null, $2, 1, $3, now())
       on conflict (objective_id) do update
         set action = 'retire', description = null, bloom_level = null, level = null, competency = null, graded = null,`,
  ],
  [
    `  const gamesRemoved: MoonsPublishResult["gamesRemoved"] = [];`,
    `  const gamesRemoved: MoonsPublishResult["gamesRemoved"] = [];
  const grading: MoonsPublishResult["grading"] = [];`,
  ],
  [
    `        competency: m.p_action === "edit" ? m.p_competency : m.competency,
      };`,
    `        competency: m.p_action === "edit" ? m.p_competency : m.competency,
        // A pending change that says nothing about the switch leaves it as it is.
        graded: m.p_action === "edit" && m.p_graded !== null ? m.p_graded : m.graded,
      };`,
  ],
  [
    `      if (next.bloom !== m.bloom_level) moves.push(\`\${m.bloom_level} becomes \${next.bloom}\`);
      await client.query(
        \`update objectives set description = $2, bloom_level = $3, level = $4, competency = $5,
                status = 'live', owner = 'console'
          where id = $1\`,
        [m.id, next.description, next.bloom, next.level, next.competency],
      );`,
    `      if (next.bloom !== m.bloom_level) moves.push(\`\${m.bloom_level} becomes \${next.bloom}\`);
      if (next.graded !== m.graded) {
        // The marks that start or stop counting: the students who have already sat this moon's check.
        const sat = await client.query<{ n: number }>(
          \`select count(distinct a.user_id)::int as n
             from attempts a join assessments s on s.id = a.assessment_id join blueprints b on b.id = s.blueprint_id
            where b.scope = 'moon' and b.objective_id = $1 and a.status = 'submitted'\`,
          [m.id],
        );
        const students = Number(sat.rows[0]?.n ?? 0);
        grading.push({ id: m.id, graded: next.graded, students });
        moves.push(
          next.graded
            ? \`becomes GRADED: its check counts as one more quiz\${students > 0 ? \`, and \${students} student\${students === 1 ? "" : "s"}' sittings start counting\` : ""}\`
            : \`stops being graded: its check leaves the gradebook\${students > 0 ? \` (\${students} student\${students === 1 ? "" : "s"}' sittings are kept)\` : ""}\`,
        );
      }
      await client.query(
        \`update objectives set description = $2, bloom_level = $3, level = $4, competency = $5, graded = $6,
                status = 'live', owner = 'console'
          where id = $1\`,
        [m.id, next.description, next.bloom, next.level, next.competency, next.graded],
      );`,
  ],
  [
    `    applied,
    gamesRemoved,
    impact: {`,
    `    applied,
    gamesRemoved,
    grading,
    impact: {`,
  ],
  [
    `    reason: body.reason, hash: body.hash, applied, gamesRemoved, relocked: result.impact.relocked,`,
    `    reason: body.reason, hash: body.hash, applied, gamesRemoved, grading, relocked: result.impact.relocked,`,
  ],
]);
console.log("moons ok");
