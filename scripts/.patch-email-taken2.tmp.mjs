import { readFileSync, writeFileSync } from "node:fs";

const f = "services/api/src/routes/auth.ts";
let s = readFileSync(f, "utf8");
const crlf = s.includes("\r\n");
if (crlf) s = s.replace(/\r\n/g, "\n");
const rep = (a, b) => {
  if (!s.includes(a)) throw new Error("missing: " + a.slice(0, 70));
  s = s.replace(a, b);
};

rep(
  "export interface SupabaseAdmin {",
  `/**
 * Supabase refuses a second account on an email (\`email_exists\`, HTTP 422). A claim or
 * registration that meets it is not "something went wrong on our side": the person typed
 * an email that already belongs to a login (found 9 Oct 2026, when a teacher claimed with
 * the address of their own student account). The route says so, in a sentence, and the
 * roster row goes back to unclaimed so they can try another address.
 */
export class EmailTakenError extends Error {
  constructor() {
    super("email_exists");
    this.name = "EmailTakenError";
  }
}

const EMAIL_TAKEN = "That email already has an account. Use a different email address.";

export interface SupabaseAdmin {`,
);

rep(
  "      if (!res.ok) {\n        throw new Error(`admin createUser failed: ${res.status}`);\n      }\n      const body = (await res.json()) as { id: string };\n      return { id: body.id };",
  "      if (!res.ok) {\n        if (res.status === 422 || res.status === 409) {\n          const why = (await res.json().catch(() => ({}))) as { error_code?: string; code?: string };\n          if ((why.error_code ?? why.code) === \"email_exists\") throw new EmailTakenError();\n        }\n        throw new Error(`admin createUser failed: ${res.status}`);\n      }\n      const body = (await res.json()) as { id: string };\n      return { id: body.id };",
);

// the teacher claim
rep(
  "        req.log.error({ err }, \"teacher claim failed after claim\");\n        if (authUserId) await admin.deleteUser(authUserId).catch(() => {});\n        await app.db\n          .query(\n            `update teacher_directory set status = 'unclaimed', claimed_at = null, claimed_by = null where employee_id = $1`,\n            [employeeId],\n          )\n          .catch(() => {});\n        throw errors.internal(\"teacher claim rolled back\");",
  "        req.log.error({ err }, \"teacher claim failed after claim\");\n        if (authUserId) await admin.deleteUser(authUserId).catch(() => {});\n        await app.db\n          .query(\n            `update teacher_directory set status = 'unclaimed', claimed_at = null, claimed_by = null where employee_id = $1`,\n            [employeeId],\n          )\n          .catch(() => {});\n        if (err instanceof EmailTakenError) throw errors.conflict(EMAIL_TAKEN);\n        throw errors.internal(\"teacher claim rolled back\");",
);

writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("ok");
