-- OCTA -- CS2a: the data keyed by BOOK (docs/COURSE-STUDIO-PLAN.md §6.4 and §6.6; instructor rulings 15 Oct 2026).
--
-- Applied TWENTY-FIFTH, after addendum-class-windows.sql. Idempotent; on a live Supabase project on its own,
-- BEFORE the code that reads it (hard rule 10):
--     pnpm db:push --file db/addendum-books.sql
--
-- A book is a curriculum: it owns its chapters (stages), and through them their moons, lesson text, figures,
-- questions and checks. CPE 412's '00'..'18' stay exactly as they are, on the 9th edition (the default book);
-- a new book's chapters are '<book-key>-NN' (ruling 1). Nothing a CPE 412 student sees changes.
--
-- ONE rule decides who reads which book, `books_read_by(user)`:
--   admin     every book
--   teacher   every book of a subject they hold a class of, ended or not (ruled 15 Oct: "every book of
--             their subjects"); nothing of another subject's. A teacher with NO class reads every subject's
--             default book (ruled the same day)
--   student   ONE book per subject: their section's un-ended class's book once it has a published chapter,
--             else the subject's default
-- The policies ask it through `my_books()` / `my_stages()`; the API (the service role, which bypasses RLS)
-- asks `books_read_by()` / `stages_read_by()` with the account, so the rule is written once.
--
-- Progress is NOT filtered (ruled 15 Oct: a student whose class moves books keeps their old progress; the
-- map shows only the current book). stage_progress keeps T2's class-scoped policies.

-- ---------- the column ----------
alter table stages add column if not exists book_id uuid references subject_books(id);
create index if not exists stages_book on stages (book_id);

-- CPE 412's chapters belong to the 9th edition (CLAUDE.md "Textbook"), whatever the default later becomes.
update stages s
   set book_id = b.id
  from subject_books b
 where s.book_id is null and s.id ~ '^[0-9]{2}$'
   and b.subject_code = 'CPE 412' and b.edition = '9th';

-- sync-content and the fixtures write CPE 412's two-digit ids without a book: those are the 9th edition's.
-- Any other id must name its book.
create or replace function stages_book_default() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.book_id is null and new.id ~ '^[0-9]{2}$' then
    select b.id into new.book_id from subject_books b where b.subject_code = 'CPE 412' and b.edition = '9th';
  end if;
  return new;
end $$;
drop trigger if exists stages_book_default on stages;
create trigger stages_book_default before insert on stages
  for each row execute function stages_book_default();

alter table stages alter column book_id set not null;

-- A chapter's place is within its book: two books each have a chapter 1.
alter table stages drop constraint if exists stages_ordinal_key;
create unique index if not exists stages_book_ordinal on stages (book_id, ordinal);

-- ---------- the subject of a chapter is its book's (CS1's placeholder, replaced) ----------
create or replace function content_subject_of(stage text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select b.subject_code from stages s join subject_books b on b.id = s.book_id where s.id = stage
$$;

-- ---------- the one rule ----------
create or replace function books_read_by(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select b.id
    from subject_books b, profiles p
   where p.id = p_user and p.deleted_at is null
     and (
       p.role = 'admin'
       or (p.role = 'teacher' and (
             exists (select 1 from classes c where c.teacher_id = p_user and c.subject_code = b.subject_code)
             -- no class at all: every subject's default book (ruled 15 Oct 2026), so the shared papers and
             -- typing in the Studio stay any teacher's; approving still needs a class (approval_verdict)
             or (b.is_default and not exists (select 1 from classes c where c.teacher_id = p_user))))
       or (p.role = 'student' and b.id = coalesce(
             -- the class's book; a class with no book takes the default, as having no class does. A book
             -- counts only once it has a PUBLISHED chapter (ruled 15 Oct 2026: BSCPE-2A was set to the 10th
             -- edition before it had any, and its student keeps the 9th until one is published).
             (select case when exists (select 1 from stages s where s.book_id = c.book_id and s.published)
                          then c.book_id end
                from classes c
               where c.section_id = p.section_id and c.subject_code = b.subject_code and c.ended_at is null
               order by c.created_at desc limit 1),
             (select d.id from subject_books d where d.subject_code = b.subject_code and d.is_default)))
     )
$$;

create or replace function stages_read_by(p_user uuid) returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id from stages s where s.book_id in (select books_read_by(p_user))
$$;

-- For policies: the caller's own answer. Security definer, so a policy on `stages` never recurses into
-- `stages`' own RLS (db/CLAUDE.md, V-30).
create or replace function my_books() returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select books_read_by(auth.uid())
$$;

create or replace function my_stages() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select stages_read_by(auth.uid())
$$;

-- An assessment's stage (if it has one) is in a book the caller reads. Blueprints are staff-only, so a
-- student's policy cannot join to them itself. An exam (no stage) is the subject's, global (ruling 4).
create or replace function assessment_in_my_books(p_assessment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select b.stage_id is null or b.stage_id in (select my_stages())
      from assessments a join blueprints b on b.id = a.blueprint_id
     where a.id = p_assessment), false)
$$;

revoke execute on function books_read_by(uuid)  from public, anon, authenticated;
revoke execute on function stages_read_by(uuid) from public, anon, authenticated;
grant  execute on function books_read_by(uuid)  to service_role;
grant  execute on function stages_read_by(uuid) to service_role;
revoke execute on function my_books()  from public, anon;
revoke execute on function my_stages() from public, anon;
revoke execute on function assessment_in_my_books(uuid) from public, anon;
grant  execute on function my_books()  to authenticated, service_role;
grant  execute on function my_stages() to authenticated, service_role;
grant  execute on function assessment_in_my_books(uuid) to authenticated, service_role;

-- ---------- the policies, each as it was AND the book ----------
drop policy if exists st_read on stages;
create policy st_read on stages for select to authenticated
  using ((published or is_staff()) and book_id in (select my_books()));
drop policy if exists st_staff on stages;
create policy st_staff on stages for all to authenticated
  using (is_staff() and book_id in (select my_books()))
  with check (is_staff() and book_id in (select my_books()));

drop policy if exists ob_read on objectives;
create policy ob_read on objectives for select to authenticated using (
  stage_id in (select my_stages()) and (
    is_staff() or (
      status = 'live' and exists (
        select 1 from stages s where s.id = objectives.stage_id and s.published
      )
    )
  )
);

drop policy if exists cb_read on content_blocks;
create policy cb_read on content_blocks for select to authenticated using (
  stage_id in (select my_stages()) and (
    is_staff() or (
      exists (select 1 from stages s where s.id = content_blocks.stage_id and s.published)
      and is_stage_unlocked(auth.uid(), stage_id)
    )
  )
);

drop policy if exists it_staff on items;
create policy it_staff on items for all to authenticated
  using (is_staff() and stage_id in (select my_stages()))
  with check (is_staff() and stage_id in (select my_stages()));

drop policy if exists bp_staff on blueprints;
create policy bp_staff on blueprints for all to authenticated
  using (is_staff() and (stage_id is null or stage_id in (select my_stages())))
  with check (is_staff() and (stage_id is null or stage_id in (select my_stages())));

drop policy if exists cd_staff_read on chapter_drafts;
create policy cd_staff_read on chapter_drafts for select to authenticated
  using (is_staff() and stage_id in (select my_stages()));
drop policy if exists ss_staff_read on stage_summaries;
create policy ss_staff_read on stage_summaries for select to authenticated
  using (is_staff() and stage_id in (select my_stages()));
drop policy if exists fig_staff_read on figures;
create policy fig_staff_read on figures for select to authenticated
  using (is_staff() and stage_id in (select my_stages()));
drop policy if exists cbv_staff_read on content_block_versions;
create policy cbv_staff_read on content_block_versions for select to authenticated
  using (is_staff() and stage_id in (select my_stages()));

drop policy if exists as_read on assessments;
create policy as_read on assessments for select to authenticated using (
  (
    (is_staff() and (section_id is null or staff_reads_section(section_id)))
    or section_id is null
    or section_id = (select section_id from profiles where id = auth.uid())
  )
  and assessment_in_my_books(id)
);
