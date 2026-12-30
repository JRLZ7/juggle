-- Room for thousands of goals, but not for one account to fill the database
-- that everyone shares.
create function public.limit_goals() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.goals where user_id = new.user_id) > 5000
    or (
      select sum(pg_column_size(body)) from public.goals
      where user_id = new.user_id
    ) > 10485760
  then
    raise exception 'This account is full' using errcode = '54000';
  end if;
  return null;
end;
$$;
-- Deleting always works, as that makes room.
create trigger limit_goals
  after insert or update on public.goals
  for each row when (not new.deleted)
  execute function public.limit_goals();

-- The newest changes by AI apps are the ones worth taking back.
create function public.limit_ai_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.ai_changes
  where user_id = new.user_id and id <= (
    select id from public.ai_changes
    where user_id = new.user_id
    order by id desc offset 100 limit 1
  );
  return null;
end;
$$;
revoke execute on function public.limit_ai_changes() from public;
create trigger limit_ai_changes
  after insert on public.ai_changes
  for each row execute function public.limit_ai_changes();
