-- R Fitness: database setup for Supabase.
--
-- 1. Put the admin's Google address in the line marked CHANGE THIS.
-- 2. Paste the whole file into Supabase > SQL Editor and press Run.
--
-- It is safe to run again: it keeps all saved data.
--
-- Who can do what:
--   not on the members list   nothing at all, even after signing in
--   member                    reads and changes only their own data
--   admin                     also reads (never changes) everyone's data, and edits the members list
--   foods                     products saved from labels are shared, so one person's entry helps everyone

begin;

create schema if not exists private;

-- ---------- members: the list of people allowed in ----------
create table if not exists public.members (
  email      text primary key check (email = lower(trim(email)) and email like '%_@_%'),
  name       text not null default '' check (length(name) <= 60),
  role       text not null default 'member' check (role in ('member', 'admin')),
  user_id    uuid unique references auth.users (id) on delete set null,
  added_at   timestamptz not null default now(),
  last_seen  timestamptz
);

do $$
declare
  first_admin text := lower(trim('admin@example.com'));   -- <<< CHANGE THIS to your Google address
begin
  if not exists (select 1 from public.members where role = 'admin') then
    if first_admin = 'admin@example.com' then
      raise exception 'Nothing was changed. Put your own Google address in the line marked CHANGE THIS, then run again.';
    end if;
    insert into public.members (email, role) values (first_admin, 'admin')
    on conflict (email) do update set role = 'admin';
  end if;
end $$;

-- ---------- data: each record is one JSON document ----------
create table if not exists public.profiles (
  id         text primary key check (length(id) between 1 and 60),
  owner      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 20000),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_owner on public.profiles (owner);

create table if not exists public.days (
  pid        text not null references public.profiles (id) on delete cascade,
  date       date not null,
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 200000),
  updated_at timestamptz not null default now(),
  primary key (pid, date)
);
create index if not exists days_date on public.days (date);

create table if not exists public.goals (
  id         text primary key check (length(id) between 1 and 60),
  pid        text not null references public.profiles (id) on delete cascade,
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 20000),
  updated_at timestamptz not null default now()
);
create index if not exists goals_pid on public.goals (pid);

create table if not exists public.foods (
  id         text primary key check (length(id) between 1 and 60),
  owner      uuid default auth.uid() references auth.users (id) on delete set null,
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 20000),
  updated_at timestamptz not null default now()
);

-- ---------- who is asking ----------
-- The address comes from the signed-in session. After someone's first visit their entry is tied to
-- that account, so another account with the same address is not let in.
create or replace function private.role_of_caller() returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m
  where m.email = lower(auth.jwt() ->> 'email')
    and (m.user_id is null or m.user_id = auth.uid())
$$;
create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$ select private.role_of_caller() is not null $$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.role_of_caller() = 'admin', false) $$;

-- Called once when the app opens. Returns null for anyone who is not on the list.
create or replace function public.my_access() returns json
language plpgsql volatile security definer set search_path = '' as $$
declare r text := private.role_of_caller();
begin
  if r is null then return null; end if;
  update public.members set user_id = null where user_id = auth.uid() and email <> lower(auth.jwt() ->> 'email');
  update public.members set user_id = auth.uid(), last_seen = now() where email = lower(auth.jwt() ->> 'email');
  return json_build_object('role', r);
end $$;

-- ---------- access rules ----------
alter table public.members  enable row level security;
alter table public.profiles enable row level security;
alter table public.days     enable row level security;
alter table public.goals    enable row level security;
alter table public.foods    enable row level security;

drop policy if exists "admin reads members"   on public.members;
drop policy if exists "admin adds members"    on public.members;
drop policy if exists "admin edits others"    on public.members;
drop policy if exists "admin removes others"  on public.members;
create policy "admin reads members"  on public.members for select to authenticated using ((select private.is_admin()));
create policy "admin adds members"   on public.members for insert to authenticated with check ((select private.is_admin()));
-- Admins cannot demote or remove themselves, so there is always at least one.
create policy "admin edits others"   on public.members for update to authenticated
  using ((select private.is_admin()) and email <> lower((select auth.jwt()) ->> 'email'))
  with check ((select private.is_admin()));
create policy "admin removes others" on public.members for delete to authenticated
  using ((select private.is_admin()) and email <> lower((select auth.jwt()) ->> 'email'));

drop policy if exists "read own or admin" on public.profiles;
drop policy if exists "add own"           on public.profiles;
drop policy if exists "change own"        on public.profiles;
drop policy if exists "delete own"        on public.profiles;
create policy "read own or admin" on public.profiles for select to authenticated
  using ((owner = (select auth.uid()) and (select private.is_member())) or (select private.is_admin()));
create policy "add own" on public.profiles for insert to authenticated
  with check (owner = (select auth.uid()) and (select private.is_member()));
create policy "change own" on public.profiles for update to authenticated
  using (owner = (select auth.uid()) and (select private.is_member()));
create policy "delete own" on public.profiles for delete to authenticated
  using (owner = (select auth.uid()) and (select private.is_member()));

-- Days and goals follow the profile they belong to.
do $$
declare t text;
begin
  foreach t in array array['days', 'goals'] loop
    execute format('drop policy if exists "read own or admin" on public.%I', t);
    execute format('drop policy if exists "add own" on public.%I', t);
    execute format('drop policy if exists "change own" on public.%I', t);
    execute format('drop policy if exists "delete own" on public.%I', t);
    execute format('create policy "read own or admin" on public.%I for select to authenticated using ((select private.is_admin()) or ((select private.is_member()) and pid in (select p.id from public.profiles p where p.owner = (select auth.uid()))))', t);
    execute format('create policy "add own" on public.%I for insert to authenticated with check ((select private.is_member()) and pid in (select p.id from public.profiles p where p.owner = (select auth.uid())))', t);
    execute format('create policy "change own" on public.%I for update to authenticated using ((select private.is_member()) and pid in (select p.id from public.profiles p where p.owner = (select auth.uid())))', t);
    execute format('create policy "delete own" on public.%I for delete to authenticated using ((select private.is_member()) and pid in (select p.id from public.profiles p where p.owner = (select auth.uid())))', t);
  end loop;
end $$;

drop policy if exists "members read"          on public.foods;
drop policy if exists "members add"           on public.foods;
drop policy if exists "change own or admin"   on public.foods;
drop policy if exists "delete own or admin"   on public.foods;
create policy "members read" on public.foods for select to authenticated using ((select private.is_member()));
create policy "members add" on public.foods for insert to authenticated
  with check (owner = (select auth.uid()) and (select private.is_member()));
create policy "change own or admin" on public.foods for update to authenticated
  using ((owner = (select auth.uid()) and (select private.is_member())) or (select private.is_admin()));
create policy "delete own or admin" on public.foods for delete to authenticated
  using ((owner = (select auth.uid()) and (select private.is_member())) or (select private.is_admin()));

-- ---------- saving ----------
create or replace function private.touch() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
do $$
declare t text;
begin
  foreach t in array array['profiles', 'days', 'goals', 'foods'] loop
    execute format('create or replace trigger touch before insert or update on public.%I for each row execute function private.touch()', t);
  end loop;
end $$;

-- Merges a change into a saved document, so two devices saving different things on one day both count.
create or replace function private.deep_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(b) <> 'object' then return b; end if;
  for k, v in select * from jsonb_each(b) loop
    a := jsonb_set(a, array[k], case when a ? k then private.deep_merge(a -> k, v) else v end, true);
  end loop;
  return a;
end $$;

-- Saves a list of changes: [{ "c": "days", "id": "...", "data": { ... } }]. All of them are saved, or none.
-- It runs with the caller's own rights, so the access rules above apply to every line.
create or replace function public.save_docs(docs jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare x jsonb; i text; d jsonb; r jsonb; res jsonb := '[]';
begin
  if jsonb_typeof(docs) <> 'array' or jsonb_array_length(docs) > 200 then
    raise exception 'save_docs takes a list of up to 200 changes' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(docs) loop
    i := x ->> 'id'; d := x -> 'data'; r := null;
    case x ->> 'c'
      when 'days' then
        insert into public.days as t (pid, date, data) values (d ->> 'pid', (d ->> 'date')::date, d)
        on conflict (pid, date) do update set data = private.deep_merge(t.data, excluded.data)
        returning to_jsonb(t) into r;
      when 'profiles' then
        update public.profiles t set data = private.deep_merge(t.data, d) where t.id = i returning to_jsonb(t) into r;
        if r is null then
          insert into public.profiles as t (id, data) values (i, d)
          on conflict (id) do update set data = private.deep_merge(t.data, excluded.data) returning to_jsonb(t) into r;
        end if;
      when 'goals' then
        update public.goals t set data = private.deep_merge(t.data, d) where t.id = i returning to_jsonb(t) into r;
        if r is null then
          insert into public.goals as t (id, pid, data) values (i, d ->> 'pid', d)
          on conflict (id) do update set data = private.deep_merge(t.data, excluded.data) returning to_jsonb(t) into r;
        end if;
      when 'foods' then
        update public.foods t set data = private.deep_merge(t.data, d) where t.id = i returning to_jsonb(t) into r;
        if r is null then
          insert into public.foods as t (id, data) values (i, d)
          on conflict (id) do update set data = private.deep_merge(t.data, excluded.data) returning to_jsonb(t) into r;
        end if;
      else raise exception 'Unknown collection' using errcode = '22023';
    end case;
    res := res || jsonb_build_array(r);
  end loop;
  return res;
end $$;

-- ---------- grants: only signed-in users reach these at all, and only these columns can be written ----------
revoke all on public.members, public.profiles, public.days, public.goals, public.foods from public, anon, authenticated;
grant select, delete on public.members, public.profiles, public.days, public.goals, public.foods to authenticated;
grant insert (email, name, role), update (name, role) on public.members to authenticated;
grant insert (id, data), update (data) on public.profiles, public.foods to authenticated;
grant insert (pid, date, data), update (data) on public.days to authenticated;
grant insert (id, pid, data), update (data) on public.goals to authenticated;

revoke all on function public.my_access(), public.save_docs(jsonb) from public, anon;
grant execute on function public.my_access(), public.save_docs(jsonb) to authenticated;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function private.role_of_caller(), private.is_member(), private.is_admin(), private.deep_merge(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
