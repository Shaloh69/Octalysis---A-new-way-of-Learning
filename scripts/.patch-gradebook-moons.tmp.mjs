// scratch: graded moons in the gradebook (docs/GRADED-MOONS-PLAN.md): one more quiz each, inside Quizzes' 30%.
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
    `  /** Best stage-check score per gradeable stage. null = NOT SAT, which is not 0. */
  checks: z.record(z.string(), Pct),`,
    `  /** Best stage-check score per gradeable stage. null = NOT SAT, which is not 0. */
  checks: z.record(z.string(), Pct),
  /**
   * Best score on each GRADED moon's check (docs/GRADED-MOONS-PLAN.md), by moon id.
   * null = not sat, which is not 0. Each counts as one more quiz, inside Quizzes.
   */
  moonChecks: z.record(z.string(), Pct).default({}),`,
  ],
  [
    `  stages: z.array(z.object({ id: z.string(), title: z.string() })),
  students: z.array(GradebookStudent),
  classAverage: z.object({
    checks: z.record(z.string(), Pct),`,
    `  stages: z.array(z.object({ id: z.string(), title: z.string() })),
  /** The graded moons a check can be sat on, in order: one more column each beside the stages. */
  moons: z.array(z.object({ id: z.string(), title: z.string() })).default([]),
  students: z.array(GradebookStudent),
  classAverage: z.object({
    checks: z.record(z.string(), Pct),
    moons: z.record(z.string(), Pct).default({}),`,
  ],
]);

patch("services/api/src/gradebook/compute.ts", [
  [
    `  /** Best stage-check result per student and stage, for checks actually sat. */
  checks: Array<{ userId: string; stageId: string; ratio: number }>;`,
    `  /** Best stage-check result per student and stage, for checks actually sat. */
  checks: Array<{ userId: string; stageId: string; ratio: number }>;
  /**
   * The GRADED moons (docs/GRADED-MOONS-PLAN.md, ruled 8 Oct 2026), live, of a gradeable stage.
   * A moon that is not graded is not here, so turning one off removes it from the grade
   * (its sittings stay; turning it back on brings the marks back).
   */
  moons?: Array<{ id: string; title: string }>;
  /** Best submitted moon-check result per student and moon. */
  moonScores?: Array<{ userId: string; objectiveId: string; ratio: number }>;`,
  ],
  [
    `  /* ---- exams: best submitted attempt ---- */`,
    `  /* ---- graded moons: one more quiz each, the same arithmetic as a stage check ---- */
  const moonBy = new Map<string, number>();
  for (const m of input.moonScores ?? []) {
    const k = \`\${m.userId}|\${m.objectiveId}\`;
    moonBy.set(k, Math.max(moonBy.get(k) ?? 0, m.ratio));
  }
  const gradedMoons = input.moons ?? [];
  const satMoons = gradedMoons.filter((m) => users.some((u) => moonBy.has(\`\${u}|\${m.id}\`)));

  /* ---- exams: best submitted attempt ---- */`,
  ],
  [
    `    quizzes: satStages.map((s) => ({ id: s.id, title: s.title })),`,
    `    quizzes: [
      ...satStages.map((s) => ({ id: s.id, title: s.title })),
      ...satMoons.map((m) => ({ id: m.id, title: m.title })),
    ],`,
  ],
  [
    `    const raw: Record<GradeComponent, number | null> = {
      project: submissionComponent(st.userId, "project"),
      quizzes: satStages.length === 0
        ? null
        : mean(satStages.map((s) => checkBy.get(\`\${st.userId}|\${s.id}\`) ?? 0))! * 100,`,
    `    const moonChecks: Record<string, number | null> = {};
    for (const m of gradedMoons) {
      const r = moonBy.get(\`\${st.userId}|\${m.id}\`);
      moonChecks[m.id] = r === undefined ? null : round1(r * 100);
    }

    // Quizzes: every stage check and every graded moon check the class has sat, each worth the
    // same; one the student has not sat is a 0 only because the class has.
    const quizRatios = [
      ...satStages.map((s) => checkBy.get(\`\${st.userId}|\${s.id}\`) ?? 0),
      ...satMoons.map((m) => moonBy.get(\`\${st.userId}|\${m.id}\`) ?? 0),
    ];
    const raw: Record<GradeComponent, number | null> = {
      project: submissionComponent(st.userId, "project"),
      quizzes: quizRatios.length === 0 ? null : mean(quizRatios)! * 100,`,
  ],
  [
    `      ...st,
      checks,`,
    `      ...st,
      checks,
      moonChecks,`,
  ],
  [
    `    stages: input.stages.map((s) => ({ id: s.id, title: s.title })),
    students,
    classAverage: {
      checks: Object.fromEntries(input.stages.map((s) => [s.id, avg(students.map((x) => x.checks[s.id] ?? null))])),`,
    `    stages: input.stages.map((s) => ({ id: s.id, title: s.title })),
    moons: gradedMoons.map((m) => ({ id: m.id, title: m.title })),
    students,
    classAverage: {
      checks: Object.fromEntries(input.stages.map((s) => [s.id, avg(students.map((x) => x.checks[s.id] ?? null))])),
      moons: Object.fromEntries(gradedMoons.map((m) => [m.id, avg(students.map((x) => x.moonChecks[m.id] ?? null))])),`,
  ],
  [
    `    ...g.stages.map((s) => \`stage_\${s.id}\`),`,
    `    ...g.stages.map((s) => \`stage_\${s.id}\`),
    ...g.moons.map((m) => \`moon_\${m.id}\`),`,
  ],
  [
    `      ...g.stages.map((st) => cell(s.checks[st.id] ?? null, 0)),`,
    `      ...g.stages.map((st) => cell(s.checks[st.id] ?? null, 0)),
      ...g.moons.map((m) => cell(s.moonChecks[m.id] ?? null, 0)),`,
  ],
]);

patch("services/api/src/gradebook/load.ts", [
  [
    `  const [stages, students, checks, exams, examScores, submissions] = await Promise.all([`,
    `  const [stages, students, checks, exams, examScores, submissions, moons, moonScores] = await Promise.all([`,
  ],
  [
    `    db.query("select user_id, kind, slug, title, status, score, max_score from submissions"),
  ]);`,
    `    db.query("select user_id, kind, slug, title, status, score, max_score from submissions"),
    // The GRADED moons (docs/GRADED-MOONS-PLAN.md): live, of a gradeable stage, switched on.
    db.query(
      \`select o.id, o.description
         from live_objectives o join stages s on s.id = o.stage_id
        where o.graded and s.gradeable
        order by s.ordinal, split_part(o.id, '.', 1), nullif(split_part(o.id, '.', 2), '')::int\`,
    ),
    // The best SUBMITTED sitting of each moon check; an open or voided one scores nothing.
    db.query(
      \`select at.user_id, b.objective_id, at.score / at.max_score as ratio
         from attempts at
         join assessments a on a.id = at.assessment_id
         join blueprints b on b.id = a.blueprint_id
        where b.scope = 'moon' and at.status = 'submitted' and at.max_score > 0\`,
    ),
  ]);`,
  ],
  [
    `    exams: exams.rows.map((r) => ({ id: r.id as string, title: r.title as string })),`,
    `    moons: moons.rows.map((r) => ({ id: r.id as string, title: \`Moon \${r.id as string}\` })),
    moonScores: moonScores.rows.map((r) => ({
      userId: r.user_id as string, objectiveId: r.objective_id as string, ratio: Number(r.ratio),
    })),
    exams: exams.rows.map((r) => ({ id: r.id as string, title: r.title as string })),`,
  ],
]);
console.log("gradebook ok");
