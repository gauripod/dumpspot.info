-- The study's answers. Run once in the Supabase SQL editor. It adds one new table and touches nothing
-- else: reports and photos are unchanged.
--
-- Visitors can add a row and read rows. They can't change or delete any, and can't choose the date.
-- The date has no time, so a row can't be matched to when someone was online.

create table if not exists public.study_answers (
  id     uuid primary key,
  v      int  not null check (v between 1 and 99),
  data   jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 8000),
  added  date not null default current_date
);

alter table public.study_answers enable row level security;

revoke all on public.study_answers from anon, authenticated;
grant select on public.study_answers to anon;
grant insert (id, v, data) on public.study_answers to anon;

drop policy if exists "read answers" on public.study_answers;
create policy "read answers" on public.study_answers for select to anon using (true);
drop policy if exists "add answers" on public.study_answers;
create policy "add answers" on public.study_answers for insert to anon
  with check (v = 2 and (data->>'v') = '2' and jsonb_array_length(data->'trials') = 12);

-- make the new table visible to the API straight away
notify pgrst, 'reload schema';
