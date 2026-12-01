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

/* ---- the test first ---- */
patch("services/api/test/teachers-api.spec.ts", [
  [
    "class FakeAdmin implements SupabaseAdmin {\n  banned = new Map<string, boolean>();\n  async createUser({ email, appMetadata }: { email: string; password: string; appMetadata: Record<string, unknown> }) {\n",
    "class FakeAdmin implements SupabaseAdmin {\n  banned = new Map<string, boolean>();\n  async createUser({ email, appMetadata }: { email: string; password: string; appMetadata: Record<string, unknown> }) {\n    // Supabase refuses a second account on an email; the real client says so with this error.\n    const taken = await pool.query(`select 1 from auth.users where lower(email) = lower($1)`, [email]);\n    if (taken.rowCount) throw new EmailTakenError();\n",
  ],
  [
    "describe(\"POST /api/v1/auth/claim-teacher\", () => {\n  const claim = (b: object) => inject(\"POST\", \"/api/v1/auth/claim-teacher\", null, b);\n",
    `describe("POST /api/v1/auth/claim-teacher", () => {
  const claim = (b: object) => inject("POST", "/api/v1/auth/claim-teacher", null, b);
  it("an email that already has an account says so (409), leaves the ID unclaimed, and another email then works", async () => {
    // The 9 Oct 2026 deployment bug: the roster's email already belonged to a student's login, the
    // claim failed after the roster row was taken, and the teacher saw "Something went wrong on our side".
    await setup(\`insert into teacher_directory (employee_id, full_name, role) values ('EMP-0400', 'Already Here', 'teacher')\`);
    await setup(\`insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'shared@octa-test.local', '{"role":"student"}'::jsonb)\`);
    const r = await claim({ employeeId: "EMP-0400", fullName: "Already Here", email: "Shared@octa-test.local", password: "a-long-password-1" });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.message).toMatch(/email .* already has an account/i);
    const still = await setup(\`select status::text as status, claimed_by from teacher_directory where employee_id = 'EMP-0400'\`);
    expect(still.rows[0]).toEqual({ status: "unclaimed", claimed_by: null });
    const ok = await claim({ employeeId: "EMP-0400", fullName: "Already Here", email: "mine@octa-test.local", password: "a-long-password-1" });
    expect(ok.statusCode, "POSITIVE CONTROL: a different email claims it").toBe(201);
    // The other account was not touched.
    const other = await setup(\`select raw_app_meta_data ->> 'role' as role from auth.users where email = 'shared@octa-test.local'\`);
    expect(other.rows[0]).toEqual({ role: "student" });
  });
`,
  ],
]);
console.log("test patched");
