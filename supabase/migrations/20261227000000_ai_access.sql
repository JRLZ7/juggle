-- Lets AI apps the person connected reach their goals. An AI signs in as the
-- person, so every rule here tells it apart by the client_id in its token,
-- which the app's own sessions do not have.
create function public.ai_client() returns text
language sql stable set search_path = '' as $$
  select auth.jwt() ->> 'client_id';
$$;

-- One row per connected AI app. Without one, an AI reaches nothing.
create table public.ai_access (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  client_id text not null check (length(client_id) <= 200),
  -- Whether it may add and change goals, or only read them.
  can_change boolean not null default false,
  -- Where the person is, so "Friday" ends when their Friday does.
  time_zone text not null default 'UTC' check (length(time_zone) <= 64),
  primary key (user_id, client_id)
);

alter table public.ai_access enable row level security;

-- An AI sees what it may do, and only the person decides it.
create policy "Read own AI access" on public.ai_access
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and ((select public.ai_client()) is null
      or client_id = (select public.ai_client()))
  );
create policy "Add own AI access" on public.ai_access
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and (select public.ai_client()) is null
  );
create policy "Change own AI access" on public.ai_access
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.ai_client()) is null)
  with check (
    user_id = (select auth.uid()) and (select public.ai_client()) is null
  );
create policy "Remove own AI access" on public.ai_access
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.ai_client()) is null);

revoke all on public.ai_access from anon, authenticated;
grant select, insert, update, delete on public.ai_access to authenticated;

-- True for the person, and for an AI they let read (or change) their goals.
create function public.may_use_goals(changing boolean) returns boolean
language sql stable set search_path = '' as $$
  select public.ai_client() is null or exists (
    select from public.ai_access
    where user_id = auth.uid()
      and client_id = public.ai_client()
      and (can_change or not changing)
  );
$$;

alter policy "Read own goals" on public.goals
  using (
    user_id = (select auth.uid()) and (select public.may_use_goals(false))
  );
-- An AI never deletes a goal, or touches a deleted one.
alter policy "Add own goals" on public.goals
  with check (
    user_id = (select auth.uid())
    and (select public.may_use_goals(true))
    and (not deleted or (select public.ai_client()) is null)
  );
alter policy "Change own goals" on public.goals
  using (
    user_id = (select auth.uid())
    and (select public.may_use_goals(true))
    and (not deleted or (select public.ai_client()) is null)
  )
  with check (
    user_id = (select auth.uid())
    and (select public.may_use_goals(true))
    and (not deleted or (select public.ai_client()) is null)
  );

-- Only the person deletes their account.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.ai_client() is not null then
    raise exception 'Only the person can delete their account'
      using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
