-- An AI may add to a goal and move things along, but what was there stays.
-- The tools it gets already work that way; this holds even for an app that
-- goes around them with its sign-in.
create function public.ai_keeps_goal() returns trigger
language plpgsql set search_path = '' as $$
declare
  was jsonb;
  steps jsonb;
  history jsonb;
begin
  if public.ai_client() is null then
    return new;
  end if;

  -- A goal the app can read.
  if jsonb_typeof(new.body) is distinct from 'object'
    or new.body ->> 'id' is distinct from new.id
    or length(trim(coalesce(new.body ->> 'text', ''))) not between 1 and 200
    or jsonb_typeof(new.body -> 'createdAt') is distinct from 'string'
    or jsonb_typeof(new.body -> 'tint') is distinct from 'string'
  then
    raise exception 'Not a goal' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if (select count(*) from public.goals where not deleted) >= 500 then
      raise exception 'Too many goals for an AI to add more'
        using errcode = '42501';
    end if;
    return new;
  end if;

  was := old.body;
  steps := coalesce(new.body -> 'steps', '[]');
  history := coalesce(new.body -> 'history', '[]');
  if new.id <> old.id
    -- Finishing a goal takes off its focus, and a new deadline its early day.
    or not new.body ?& array(
      select jsonb_object_keys(was - 'pinned' - 'deadlineEarliest'))
    or new.body -> 'createdAt' is distinct from was -> 'createdAt'
    or new.body -> 'tint' is distinct from was -> 'tint'
    or (was ? 'why' and trim(coalesce(new.body ->> 'why', '')) = '')
    or not starts_with(
      coalesce(new.body ->> 'notes', ''), coalesce(was ->> 'notes', ''))
    or not history @> coalesce(was -> 'history', '[]')
    or not coalesce(new.body -> 'milestones', '[]')
      @> coalesce(was -> 'milestones', '[]')
    -- Each open step is still there, on any day, or finished.
    or exists (
      select from jsonb_array_elements(coalesce(was -> 'steps', '[]')) as step
      where not steps @> jsonb_build_array(step - 'due' - 'focus')
        and not history @> jsonb_build_array(
          jsonb_build_object('stepId', step -> 'id', 'text', step -> 'text'))
    )
  then
    raise exception 'An AI cannot remove anything from a goal'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger ai_keeps_goal
  before insert or update on public.goals
  for each row execute function public.ai_keeps_goal();
