-- One row per goal. The app keeps its own copy, so this is only for syncing.
create table public.goals (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  id text not null check (length(id) <= 64),
  -- The goal as the app saves it; null once deleted.
  body jsonb check (pg_column_size(body) <= 262144),
  -- When the person last changed it. The newest change wins.
  edited_at timestamptz not null,
  deleted boolean not null default false,
  primary key (user_id, id),
  check (deleted or body is not null)
);

-- Everyone reaches only their own goals.
alter table public.goals enable row level security;

create policy "Read own goals" on public.goals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Add own goals" on public.goals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Change own goals" on public.goals
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.goals from anon, authenticated;
grant select, insert, update on public.goals to authenticated;

-- Skips a change older than the one saved, and never trusts a clock that
-- runs ahead, which would win over every later change.
create function public.keep_newest_goal() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.edited_at := least(new.edited_at, clock_timestamp());
  if tg_op = 'UPDATE' and new.edited_at < old.edited_at then
    return null;
  end if;
  return new;
end;
$$;

create trigger keep_newest_goal
  before insert or update on public.goals
  for each row execute function public.keep_newest_goal();

-- Lets people delete their own account; their goals go with it.
create function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
