# db — Supabase Postgres

Apply in order. **The order is load-bearing** — `inv_24` calls `sus_score()`, defined in the
feedback addendum.

**Local (Docker):** `pnpm db:reset` runs all four.
```
local-bootstrap.sql -> schema.sql -> addendum-feedback.sql -> addendum-audit.sql
```

**Supabase: skip `local-bootstrap.sql`.** It creates the `auth` schema, `auth.uid()`, and the
three roles that Supabase already provides. Running it there shadows the real ones and every RLS
test silently becomes a lie.

## Corrections already applied (see docs/VERIFICATION.md)
- **V-1** `stages.gradeable`; Stage 00 is `false`; blueprint sampling excludes it
- **V-2** role changes blocked by the `profiles_no_self_promote` TRIGGER, not by a
  self-referencing RLS policy (a policy that selects from its own table recurses)
- **V-3** `items.family_id` is the stable identity across versions; `items.id` is per-version;
  `attempt_items` references `items.id` only — there is no `item_version` column
- **V-4** no client INSERT policy on `responses` or `attempt_items`, deliberately
- **V-7** `cb_read` checks `stages.published` as well as `is_stage_unlocked()`

## Applied — third and fourth verification passes

All thirteen third-pass findings are **applied directly in `schema.sql`** (there is no deployed
database to migrate, so they went into the file rather than an addendum). The fourth pass added
three more, found by running the schema rather than reading it. Full record in
`docs/VERIFICATION.md`.

**Three Postgres semantics this schema has already been bitten by. Do not undo these:**

1. **`nullif(current_setting('x', true), '')` before every cast.** A rolled-back custom GUC reverts
   to the empty string, not NULL. `''::jsonb` raises — inside `jwt_role()`, inside `is_staff()`,
   inside nearly every policy, on any pooled connection. (V-28)
2. **Column privileges are additive to table privileges.** `revoke select (seed)` did nothing while
   table-level SELECT was granted. The table grant is revoked and readable columns are granted back
   by name; a column added later is unreadable to students until granted. (V-29)
3. **A policy's subqueries are subject to RLS.** `rs_own` joined to the staff-only `blueprints` and
   therefore denied everything for students, silently. Checks that must see a staff-only table go
   in a `security definer` helper — `attempt_withholds_verdict()`, like `is_stage_unlocked()`. (V-30)

**`assessment_secrets` has a `using(false)` deny-all policy, not zero policies.** RLS-on-with-no-
policy would also be service-role-only, but INV-02 flags it and the intent would be inferred from
an absence. The explicit policy writes it down.

## Invariants
Every structural rule that CAN be a constraint SHOULD be a constraint. `run_invariants()` is for
rules a constraint cannot express. Do not write a checker for something a unique index already
guarantees.

## Every stage has a book (the twenty-fifth file, CS2a, 15 Oct 2026)

`addendum-books.sql` (`docs/COURSE-STUDIO-PLAN.md` §6.4, §6.6): `stages.book_id` (not null; CPE 412's `'00'..'18'`
on the 9th edition; a two-digit id inserted without a book gets it by trigger; any other id names its book, as
`<book-key>-NN`), `ordinal` unique **per book**, and `content_subject_of()` reads the book. **`books_read_by(user)`
is the one rule** for who reads which book: the admin every book; a teacher every book of a subject they hold a
class of (ended or not); a student ONE book per subject, their un-ended class's **once it has a published
chapter**, else the subject's default (instructor, 15 Oct: the deployment's BSCPE-2A was set to the empty 10th
edition and keeps the 9th). Policies ask `my_books()` / `my_stages()` / `assessment_in_my_books()`; the API asks
`stages_read_by()` (`services/api/src/scope.ts`, `bookFilter` / `assertReadsStage`). Progress is NOT filtered
(ruled: old progress is kept, off the map). Never list stages, items, moons, drafts or checks without it.
Tested by `books-rls.spec.ts` (166) and `books-api.spec.ts` (13).

## A class's own window on a stage check (the twenty-fourth file, 15 Oct 2026)

`addendum-class-windows.sql` (T2 5.10, instructor: "Build it now"): `class_assessment_windows` (class, assessment;
opens, closes, attempts, each null = the shared paper's). **A stage check only**, by trigger (an exam is global,
ruling 4; a moon check follows its stage's row). **`effective_assessment_window(user, assessment)` is the one
rule**: Start (`engine-repo.ts`), the reader (`routes/stages.ts`) and the moon panel (`routes/journeys.ts`) all ask
it; never compare `assessments.closes_at` directly again. API-written only (no write policy); staff read their
classes' rows. Tested by `class-windows-rls.spec.ts` and `class-windows-api.spec.ts`.

## T2, staff chat and the sitting guards (files twenty to twenty-three, 9-15 Oct 2026)

- `addendum-class-scope.sql`: a teacher reads the students of the classes they hold (ended or not) and writes
  only where the class runs; the admin reads all and writes only their own. `staff_reads_section()` and friends
  read `auth.uid()` inside (no actor argument). One question per CLASS in Lecture Mode. **Never put `is_staff()`
  back on a student-data policy**: `class-scope-rls.spec.ts` (807 tests) fails.
- `addendum-class-avatars.sql`: `can_see_avatar()` / `can_remove_avatar()` ask the class.
- `addendum-staff-chat.sql`: room kinds `staff` (one) and `staff_direct` (an ordered pair, its two members only,
  not the admin); `profiles.last_seen_at`, written by the API for staff only.
- `addendum-sitting-guards.sql`: five more `attempt_events` kinds (`docs/ANTI-CHEAT.md`).

## The first-run tour (the nineteenth file, 9 Oct 2026)

`addendum-tour.sql`: one column, `profiles.tour_seen_at` (null = the account has not had the tour),
set once by `POST /api/v1/profile/tour` and never moved (instructor, 9 Oct: "in the database", not the
browser). It is a convenience and never a grade, so unlike the picture's columns it has no write guard;
what is tested (`services/api/test/tour.spec.ts`, red first, and a mutation check that the set-once rule
bites) is that nobody can write ANOTHER person's flag (`p_update`'s `id = auth.uid()` leaves it at zero
rows) and that anon reads nothing. Applied to the deployment (ddvxkbcelpqydnjkffdr) before the code.

## Graded moons (the eighteenth file, 9 Oct 2026)

`addendum-graded-moons.sql`: `objectives.graded` (default true) and `objective_edits.graded` (null =
unchanged), blueprint scope `moon` (one per moon: `blueprints_one_check_per_moon`), `live_objectives`
carries `graded`, INV-12 exempts `objective` and `moon` papers. **Never write `objectives.graded`
outside the Studio's publish** (`services/api/src/moons.ts`): it is a teacher's published decision
with a reason and an audit row, and it changes the gradebook.

## Never
- Disable RLS "temporarily" to debug. Use the service role in a scratch branch instead.
- Add an UPDATE or DELETE path to `responses`. Corrections void an attempt; they never edit
  history.
- Add an UPDATE, DELETE or TRUNCATE path to `audit_log` (append-only since 28 Sep 2026). A
  correction is a new entry. Fixtures suspend `audit_log_no_delete` by name, as the owner.
- Add a client INSERT policy to `responses` or `attempt_items`.
- Add an UPDATE, DELETE or TRUNCATE path to `attempt_events` (append-only since 30 Sep 2026,
  ruling 3: every time a student left a paper). API-written only; staff read it. Fixtures
  suspend `attempt_events_no_delete` by name, as `audit_log`'s are.
- Add a write path of any kind to `objective_progress` (a moon's mastery, WEB-REVAMP 3.7a,
  30 Sep 2026). The grading service inserts it in `recordAnswer()`, beside the response it
  cites; a trigger refuses a row that is not a correct, counting answer (a final never counts);
  UPDATE, DELETE and TRUNCATE are refused for every role. No staff write, unlike
  `stage_progress`: a planet is opened by hand on `/locks`, never by editing mastery.
  Fixtures suspend `objective_progress_no_delete` by name, before `responses`.
- Add a client write policy to any `assistant_*` table (B2, 7 Oct 2026). Teachers read their
  own rows; every write is the API's. An accepted `assistant_units` row is frozen for every
  role (`assistant_units_guard`): a change is a new version. Fixtures suspend that trigger by
  name. `as_local_ollama_paused` stays until the instructor orders the local-Ollama update.
- Put an engine key, sealed or not, in any table or column (round six, 7 Oct 2026). Keys live
  in each teacher's app, in Windows Credential Manager; `addendum-assistant-v6.sql` retired
  B2's `assistant_engine_keys`, a step's `key_id` and the server tick, and
  `assistant-rls.spec.ts` fails if a key table or key column comes back.
- Add a client write policy to `objectives` or `objective_edits` (Studio E2, 8 Oct 2026).
  `ob_staff` was DROPPED, as `cb_staff` was: a staff token cannot write a moon, so Publish
  cannot be bypassed; the API (the service role) is the only writer, and `studio-moons-api.spec.ts`
  proves a teacher's token is refused. A student reads only a `live` moon (`ob_read`,
  `live_objectives`); `is_stage_unlocked()` counts live moons only. Never DELETE a moon that has
  questions or a record: retire it (`status = 'retired'`).
- Add a client write path to `profiles.avatar_path`, `avatar_updated_at` or `avatar_removed_at`
  (PROFILES, 8 Oct 2026). `profiles` lets a student update their own row and staff write all of
  it, so a policy could not exclude three columns: `profiles_avatar_guard` refuses a change unless
  the API's transaction sets `app.allow_avatar_change`, for every role including service_role.
  `can_see_avatar()` and `can_remove_avatar()` are executable by the API's connection only (they
  take the viewer as an argument). `profile-images` is a private bucket with no client policy;
  `profiles-rls.spec.ts` fails if any of this changes.
- Drop an item row. Retire it.
