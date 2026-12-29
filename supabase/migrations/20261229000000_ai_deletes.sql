-- Lets a person allow an AI app to delete whole goals. It is off until they
-- turn it on, and a goal deleted this way can be brought back.
alter table public.ai_access
  add column can_delete boolean not null default false;

create function public.may_delete_goals() returns boolean
language sql stable set search_path = '' as $$
  select public.ai_client() is null or exists (
    select from public.ai_access
    where user_id = auth.uid()
      and client_id = public.ai_client()
      and can_change
      and can_delete
  );
$$;

-- An AI still never touches a goal that is deleted already.
alter policy "Change own goals" on public.goals
  with check (
    user_id = (select auth.uid())
    and (select public.may_use_goals(true))
    and (not deleted or (select public.may_delete_goals()))
  );

-- What was in a goal still stays, unless the goal goes as a whole.
alter function public.ai_keeps_goal() rename to ai_keeps_goal_contents;
drop trigger ai_keeps_goal on public.goals;
create trigger ai_keeps_goal
  before insert or update on public.goals
  for each row when (not new.deleted)
  execute function public.ai_keeps_goal_contents();

create function public.ai_deletes_whole_goal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.ai_client() is not null
    and (tg_op = 'INSERT' or new.id <> old.id or new.body is not null)
  then
    raise exception 'Not a goal' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger ai_deletes_whole_goal
  before insert or update on public.goals
  for each row when (new.deleted)
  execute function public.ai_deletes_whole_goal();

-- Null when the AI deleted the goal.
alter table public.ai_changes alter column after drop not null;

create or replace function public.keep_ai_change() returns trigger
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
      -- Added and deleted in one go: there is nothing to bring back.
      delete from public.ai_changes
      where user_id = new.user_id and goal_id = new.id
        and before is null and after is null;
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
