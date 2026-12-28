-- A private, versioned log per account. No session tokens are saved in this table.
create table public.tempo_logs (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  version uuid not null default gen_random_uuid(),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['history','routines','tracking','library','unit']
    and jsonb_typeof(payload->'history') = 'array'
    and jsonb_typeof(payload->'routines') = 'array'
  )
);
alter table public.tempo_logs enable row level security;
revoke all on public.tempo_logs from public, anon, authenticated;
grant select, insert on public.tempo_logs to authenticated;
grant update (payload, version) on public.tempo_logs to authenticated;
create policy read_own_log on public.tempo_logs for select to authenticated
  using (owner_id = (select auth.uid()));
create policy add_own_log on public.tempo_logs for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy update_own_log on public.tempo_logs for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
