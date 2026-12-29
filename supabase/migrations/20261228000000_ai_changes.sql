-- What AI apps changed, so the person can take it back. Only the database
-- writes here, and an AI can neither see it nor clear it.
create table public.ai_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  goal_id text not null,
  -- The goal just before; null when the AI added it.
  before jsonb,
  after jsonb not null,
  at timestamptz not null default clock_timestamp()
);
create index ai_changes_newest on public.ai_changes (user_id, at desc);

alter table public.ai_changes enable row level security;

create policy "Read own AI changes" on public.ai_changes
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.ai_client()) is null);
create policy "Remove own AI changes" on public.ai_changes
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.ai_client()) is null);

revoke all on public.ai_changes from anon, authenticated;
grant select, delete on public.ai_changes to authenticated;

create function public.keep_ai_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was jsonb;
begin
  if public.ai_client() is null then
    -- A goal the person deletes leaves no copy behind.
    if new.deleted then
      delete from public.ai_changes
      where user_id = new.user_id and goal_id = new.id;
    end if;
    return null;
  end if;

  if tg_op = 'UPDATE' then
    was := old.body;
    if was = new.body then
      return null;
    end if;
    -- Several edits in one go are one change, unless the person edited the
    -- goal in between.
    update public.ai_changes
    set after = new.body, at = clock_timestamp()
    where id = (
        select id from public.ai_changes
        where user_id = new.user_id and goal_id = new.id
        order by id desc limit 1
      )
      and client_id = public.ai_client()
      and after = was
      and at > clock_timestamp() - interval '10 minutes';
    if found then
      return null;
    end if;
  end if;

  delete from public.ai_changes
  where user_id = new.user_id and at < clock_timestamp() - interval '30 days';
  insert into public.ai_changes (user_id, client_id, goal_id, before, after)
  values (new.user_id, public.ai_client(), new.id, was, new.body);
  return null;
end;
$$;
revoke execute on function public.keep_ai_change() from public;

create trigger keep_ai_change
  after insert or update on public.goals
  for each row execute function public.keep_ai_change();
