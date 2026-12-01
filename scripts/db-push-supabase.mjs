#!/usr/bin/env node
// OCTA — apply the schema to a Supabase project.
//
// THREE files, not four. `db/local-bootstrap.sql` is LOCAL ONLY: Supabase
// already provides the auth schema, auth.uid(), and the anon/authenticated/
// service_role roles. Applying it there would shadow the real ones and every RLS
// test would silently become a lie. This script refuses to load it.
//
//   node scripts/db-push-supabase.mjs            apply
//   node scripts/db-push-supabase.mjs --check    connect + report state, change nothing
//   node scripts/db-push-supabase.mjs --reset    DROP the public schema first
//   node scripts/db-push-supabase.mjs --file db/addendum-drafts.sql
//        apply ONE idempotent file to a live project, nothing else re-run
//        (how a schema change reaches the deployment: CLAUDE.md, 5 Oct 2026)
//
// Connection comes from SUPABASE_DB_SESSION in .env (session pooler, port 5432).
// The transaction pooler on 6543 cannot run DDL reliably — use session mode.

import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/*
 * SIX FILES, IN THIS ORDER. Five of them here plus `local-bootstrap.sql`, which
 * is local-only and forbidden below.
 *
 * `addendum-submissions.sql` was MISSING from this list, and the live Supabase
 * project proves what that costs: it was pushed with 21 tables where the schema
 * defines 22, and the absent one is `submissions` -- labs, the project and
 * participation, which is **40% of the grade**.
 *
 * This is the same defect root `CLAUDE.md` records against `scripts/db-reset.mjs`.
 * It was fixed there and never here, so the local stack was correct and every
 * deployment silently was not. Nothing failed: the schema applied cleanly, the
 * API started, and the gap only appears if you count tables.
 */
const FILES = [
  "db/schema.sql",
  "db/addendum-feedback.sql",
  "db/addendum-submissions.sql",
  "db/addendum-audit.sql",
  // Scheduled work. This is where pg_cron actually EXISTS -- locally the
  // extension is absent and the file only creates the functions.
  "db/addendum-cron.sql",
  // Drafted lesson text (5 Oct 2026). Idempotent: `--file` sends it alone to a live project.
  "db/addendum-drafts.sql",
  // Figures, recreated as our own SVG (6 Oct 2026). Idempotent: `--file` sends it alone.
  "db/addendum-figures.sql",
  // The class chat (6 Oct 2026): rooms, messages, Realtime, the private bucket. Idempotent.
  "db/addendum-chat.sql",
  // Leaving a paper submits it (ruling 4, 6 Oct 2026): two new sitting events. Idempotent.
  "db/addendum-sitting.sql",
  // The drafting assistant (B2, 7 Oct 2026): books, jobs, steps, briefs, frozen
  // units, sealed keys, the private crops bucket. Idempotent.
  "db/addendum-assistant.sql",
  "db/addendum-assistant-v6.sql",
  "db/addendum-teachers.sql",
  "db/addendum-studio.sql",
  "db/addendum-studio-editor.sql",
  "db/addendum-studio-moons.sql",
  // Profile pictures (PROFILES, 8 Oct 2026): three columns, the API-only guard, the
  // two questions the API asks, the private profile-images bucket. Idempotent.
  "db/addendum-profiles.sql",
  // Graded moons (8 Oct 2026): objectives.graded, the moon-check blueprint scope, INV-12. Idempotent.
  "db/addendum-graded-moons.sql",
  // The first-run tour (9 Oct 2026; db/addendum-tour.sql): remembered per account, in the database.
  "db/addendum-tour.sql",
  // T2 (9 Oct 2026): a teacher holds their own classes: the class-scoped read/write helpers and policies. Idempotent.
  "db/addendum-class-scope.sql",
  // T2 (9 Oct 2026): a picture follows the class: can_see_avatar() and can_remove_avatar() ask the class. Idempotent.
  "db/addendum-class-avatars.sql",
  // T2 (9 Oct 2026): teachers talk to one another: the staff room, private staff threads, last_seen_at. Idempotent.
  "db/addendum-staff-chat.sql",
  // Anti-cheat (15 Oct 2026): five more kinds of sitting event: lost focus, system keys, blocked actions. Idempotent.
  "db/addendum-sitting-guards.sql",
  // T2 5.10 (15 Oct 2026): a class's own window and attempt limit on a stage check (moon checks follow). Idempotent.
  "db/addendum-class-windows.sql",
  // CS2a (15 Oct 2026): every stage has a book; who reads which book is books_read_by(). Idempotent.
  "db/addendum-books.sql",
];
const FORBIDDEN = "local-bootstrap";

const c = {
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

async function loadEnvFile() {
  try {
    const raw = await readFile(resolve(ROOT, ".env"), "utf8");
    return Object.fromEntries(
      raw
        .split("\n")
        .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
        .map((l) => {
          const i = l.indexOf("=");
          return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
        }),
    );
  } catch {
    return {};
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const argv = process.argv.slice(2);
  const fileArg = argv.includes("--file") ? argv[argv.indexOf("--file") + 1] : null;
  const only = fileArg ? fileArg.split(String.fromCharCode(92)).join("/") : fileArg;
  if (only !== null && (!only || !FILES.includes(only))) {
    console.error(c.red(`\n--file takes one of: ${FILES.join(", ")}\n`));
    process.exit(1);
  }
  const env = { ...(await loadEnvFile()), ...process.env };
  const conn = env.SUPABASE_DB_SESSION;

  if (!conn) {
    console.error(c.red("\nSUPABASE_DB_SESSION is not set in .env.\n"));
    process.exit(1);
  }
  if (conn.includes(":6543")) {
    console.error(
      c.red("\nThat is the transaction pooler (:6543). DDL needs session mode (:5432).\n"),
    );
    process.exit(1);
  }

  /*
   * THE CONNECTION AND `SUPABASE_URL` MUST NAME THE SAME PROJECT.
   *
   * This script reads SUPABASE_DB_SESSION; every other migration script reads
   * DATABASE_URL. And `env` above merges the ROOT .env underneath process.env,
   * so an unset SUPABASE_DB_SESSION does not fail — it silently falls through
   * to whatever project the root .env happens to describe.
   *
   * Measured 25 Sep 2026, mid-migration: every variable in the operator's env
   * pointed at the new project, SUPABASE_DB_SESSION was not among them, and
   * `--check` connected to the OLD one and reported its 21 tables. The only
   * reason that was caught is that `--check` was run first and someone read the
   * host line. `--reset` runs `drop schema public cascade`.
   *
   * A ref mismatch is never intentional, so it is fatal rather than a warning —
   * including on --check, because --check exists to tell you where you are
   * pointed and must not be the one command that lies about it.
   */
  const refFrom = (s) =>
    s?.match(/postgres\.([a-z0-9]{20})/)?.[1] ??
    s?.match(/https:\/\/([a-z0-9]{20})\.supabase\.co/)?.[1] ??
    null;

  const connRef = refFrom(conn);
  const urlRef = refFrom(env.SUPABASE_URL);

  if (connRef && urlRef && connRef !== urlRef) {
    console.error(c.red("\nRefusing to run: these name two different Supabase projects.\n"));
    console.error(c.dim(`  SUPABASE_DB_SESSION -> ${connRef}`));
    console.error(c.dim(`  SUPABASE_URL        -> ${urlRef}\n`));
    console.error(
      c.dim(
        "  One of them is stale. The root .env is merged underneath your shell\n" +
          "  environment, so an unset SUPABASE_DB_SESSION silently uses the project\n" +
          "  described there. Set both, in the same place, to the same project.\n",
      ),
    );
    process.exit(1);
  }

  console.log(c.bold("\nOCTA — apply schema to Supabase\n"));
  console.log(c.dim(`  host  ${conn.replace(/:[^:@]*@/, ":****@")}`));

  const client = new pg.Client({
    connectionString: conn,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 20000,
    statement_timeout: 120000,
  });

  try {
    await client.connect();
  } catch (err) {
    console.error(c.red(`\n  cannot connect: ${String(err.message).split("\n")[0]}\n`));
    process.exit(1);
  }

  const who = await client.query(
    "select current_user cu, current_database() db, version() v",
  );
  console.log(
    c.green(`  connected`) + c.dim(`  user=${who.rows[0].cu} db=${who.rows[0].db}`),
  );
  console.log(c.dim(`  ${who.rows[0].v.split(" on ")[0]}`));

  // Sanity: this must be a real Supabase project, not a local database that
  // would then get the wrong file set.
  const authCheck = await client.query(
    "select count(*)::int n from information_schema.tables where table_schema='auth' and table_name='users'",
  );
  if (authCheck.rows[0].n === 0) {
    console.error(
      c.red("\n  auth.users not found. This does not look like a Supabase project."),
    );
    console.error(c.red("  Refusing to apply — a local database needs db:reset instead.\n"));
    await client.end();
    process.exit(1);
  }
  console.log(c.green("  auth.users present") + c.dim("  (confirmed Supabase)"));

  const existing = await client.query(
    "select count(*)::int n from information_schema.tables where table_schema='public'",
  );
  console.log(c.dim(`  public tables currently: ${existing.rows[0].n}`));

  if (args.has("--check")) {
    console.log(c.dim("\n  --check: nothing applied.\n"));
    await client.end();
    return;
  }

  if (args.has("--reset")) {
    console.log(c.yellow("\n  --reset: dropping the public schema"));
    await client.query("drop schema public cascade; create schema public;");

    // CRITICAL, and this took a broken project to learn.
    //
    // `drop schema public cascade` destroys the ALTER DEFAULT PRIVILEGES that
    // Supabase attaches to that schema. Without restoring them, every table
    // created afterwards has NO grants for anon/authenticated/service_role, and
    // the whole database answers 42501 "permission denied" -- to the grading
    // service too. RLS looks fine; nothing can reach the tables to be filtered.
    //
    // These must be set BEFORE schema.sql runs so its tables inherit them.
    // schema.sql then revokes from anon deliberately, which is the intended end
    // state (V-15).
    await client.query(`
      grant usage on schema public to anon, authenticated, service_role;
      grant all   on schema public to postgres;
      alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
      alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    `);
    console.log(c.green("  public schema recreated, default privileges restored"));
  } else if (only) {
    console.log(c.dim(`
  --file: applying ${only} alone (it must be idempotent)`));
  } else if (existing.rows[0].n > 0) {
    console.log(
      c.yellow(
        `\n  ${existing.rows[0].n} table(s) already exist. Re-applying will fail on CREATE TYPE.`,
      ),
    );
    console.log(c.yellow("  Re-run with --reset to start clean.\n"));
    await client.end();
    process.exit(1);
  }

  console.log("");
  for (const f of only ? [only] : FILES) {
    if (f.includes(FORBIDDEN)) {
      console.error(c.red(`  refusing to apply ${f} to a Supabase project`));
      process.exit(1);
    }
    process.stdout.write(`  ${f.padEnd(30)} ... `);
    const sql = await readFile(resolve(ROOT, f), "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("commit");
      console.log(c.green("ok"));
    } catch (err) {
      await client.query("rollback").catch(() => {});
      console.log(c.red("FAILED"));
      console.error(c.red(`\n  ${String(err.message).split("\n")[0]}`));
      if (err.position) console.error(c.dim(`  at character ${err.position}`));
      await client.end();
      process.exit(1);
    }
  }

  // Invariants
  console.log("\n  " + c.bold("invariants"));
  const EXPECTED = new Set(["INV-18", "INV-27", "INV-28", "INV-29"]);
  const inv = await client.query(
    "select id, name, severity, offending_count from run_invariants() where offending_count > 0 order by id",
  );
  let fails = 0;
  for (const r of inv.rows) {
    const n = Number(r.offending_count);
    if (EXPECTED.has(r.id)) {
      console.log(`    ${c.dim("note")}  ${r.id} ${c.dim("(expected on an unseeded database)")}`);
    } else if (r.severity === "fail") {
      fails++;
      console.log(`    ${c.red("FAIL")}  ${r.id}  ${r.name}  ${n} row(s)`);
    } else {
      console.log(`    ${c.yellow("warn")}  ${r.id}  ${r.name}  ${n} row(s)`);
    }
  }
  if (inv.rows.length === 0) console.log("    " + c.green("all clear"));

  const stages = await client.query("select count(*)::int n from stages");
  const edges = await client.query(
    "select count(*)::int n from stages s, lateral unnest(s.prereq) p",
  );
  console.log(
    c.dim(`\n  seeded: ${stages.rows[0].n} stages, ${edges.rows[0].n} prerequisite edges`),
  );

  await client.end();

  if (fails > 0) {
    console.log(c.red(`\n  ${fails} structural invariant(s) failing.\n`));
    process.exit(1);
  }
  console.log(c.green("\n  Supabase schema applied and legal.\n"));
}

main().catch((err) => {
  console.error(c.red(`\n${err.stack || err.message}\n`));
  process.exit(1);
});
