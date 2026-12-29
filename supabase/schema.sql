-- Úkolix: databáze. Celý soubor vložte do Supabase > SQL Editor a spusťte. Jde pustit i opakovaně.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default ''
);
create table if not exists public.user_settings (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.groups (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 60),
  owner uuid not null references auth.users(id) on delete cascade,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (group_id, user_id)
);
create table if not exists public.group_invites (
  code text primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create table if not exists public.tasks (
  id uuid primary key,
  group_id uuid references public.groups(id) on delete set null,
  owner uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  note text not null default '',
  priority smallint not null default 2 check (priority between 1 and 3),
  due_date date,
  due_time text,
  remind integer,
  calendar boolean not null default false,
  repeat jsonb,
  checklist jsonb not null default '[]',
  done_at timestamptz,
  done_by uuid,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Kolikrát se úkol odložil a jestli je skupina nákupní seznam.
alter table public.tasks add column if not exists moves smallint not null default 0;
alter table public.groups add column if not exists kind text not null default 'tasks' check (kind in ('tasks', 'list'));
create index if not exists tasks_group on public.tasks(group_id);
create index if not exists tasks_owner on public.tasks(owner);

-- Kdo je členem skupiny. Mimo pravidla, aby se pravidla necyklila.
create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from group_members where group_id = g and user_id = auth.uid()) $$;

create or replace function public.shares_group_with(u uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from group_members a join group_members b using (group_id)
                  where a.user_id = auth.uid() and b.user_id = u) $$;

-- Starší změna nikdy nepřepíše novější (když se telefon připojí po delší době).
create or replace function public.keep_newest() returns trigger
language plpgsql set search_path = public as
$$ begin
  if new.updated_at < old.updated_at then return null; end if;
  return new;
end $$;
drop trigger if exists tasks_newest on public.tasks;
create trigger tasks_newest before update on public.tasks for each row execute function public.keep_newest();

create or replace function public.guard_group() returns trigger
language plpgsql set search_path = public as
$$ begin
  if new.updated_at < old.updated_at then return null; end if;
  if new.owner <> old.owner then raise exception 'Vlastníka skupiny nejde změnit.'; end if;
  if new.deleted and not old.deleted and auth.uid() <> old.owner then
    raise exception 'Skupinu může smazat jen ten, kdo ji založil.';
  end if;
  return new;
end $$;
drop trigger if exists groups_guard on public.groups;
create trigger groups_guard before update on public.groups for each row execute function public.guard_group();

create or replace function public.add_owner() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  insert into group_members(group_id, user_id) values (new.id, new.owner) on conflict do nothing;
  return new;
end $$;
drop trigger if exists groups_owner on public.groups;
create trigger groups_owner after insert on public.groups for each row execute function public.add_owner();

create or replace function public.create_invite(g uuid) returns text
language plpgsql security definer set search_path = public as
$$ declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  raw text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  c text := '';
begin
  if not is_member(g) then raise exception 'Do téhle skupiny nepatříte.'; end if;
  for i in 0..9 loop
    c := c || substr(letters, 1 + (('x' || substr(raw, 1 + i * 2, 2))::bit(8)::int % 31), 1);
  end loop;
  delete from group_invites where expires_at < now();
  insert into group_invites(code, group_id, created_by) values (c, g, auth.uid());
  return c;
end $$;

create or replace function public.accept_invite(c text) returns uuid
language plpgsql security definer set search_path = public as
$$ declare g uuid;
begin
  if auth.uid() is null then raise exception 'Nejdřív se přihlaste.'; end if;
  select i.group_id into g from group_invites i join groups x on x.id = i.group_id and not x.deleted
    where i.code = upper(regexp_replace(c, '[^A-Za-z0-9]', '', 'g')) and i.expires_at > now();
  if g is null then raise exception 'Pozvánka neplatí nebo už vypršela.'; end if;
  insert into group_members(group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

revoke all on function public.create_invite(uuid), public.accept_invite(text), public.is_member(uuid), public.shares_group_with(uuid) from public, anon;
grant execute on function public.create_invite(uuid), public.accept_invite(text), public.is_member(uuid), public.shares_group_with(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.tasks enable row level security;

drop policy if exists p_read on public.profiles;
drop policy if exists p_write on public.profiles;
drop policy if exists p_change on public.profiles;
create policy p_read on public.profiles for select to authenticated using (id = auth.uid() or shares_group_with(id));
create policy p_write on public.profiles for insert to authenticated with check (id = auth.uid());
create policy p_change on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists s_all on public.user_settings;
create policy s_all on public.user_settings for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists g_read on public.groups;
drop policy if exists g_add on public.groups;
drop policy if exists g_change on public.groups;
create policy g_read on public.groups for select to authenticated using (owner = auth.uid() or is_member(id));
create policy g_add on public.groups for insert to authenticated with check (owner = auth.uid() or is_member(id));
create policy g_change on public.groups for update to authenticated using (is_member(id)) with check (is_member(id));

drop policy if exists m_read on public.group_members;
drop policy if exists m_leave on public.group_members;
create policy m_read on public.group_members for select to authenticated using (is_member(group_id));
create policy m_leave on public.group_members for delete to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.owner = auth.uid()));

drop policy if exists t_all on public.tasks;
create policy t_all on public.tasks for all to authenticated
  using ((group_id is null and owner = auth.uid()) or is_member(group_id))
  with check ((group_id is null and owner = auth.uid()) or is_member(group_id));

grant select, insert, update on public.profiles, public.user_settings, public.groups, public.tasks to authenticated;
grant select, delete on public.group_members to authenticated;
revoke all on public.profiles, public.user_settings, public.groups, public.group_members, public.group_invites, public.tasks from anon;

-- Změny se posílají na druhé zařízení hned.
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['tasks', 'groups', 'group_members'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Propojení s kalendářem. Obsahuje klíče, proto sem smí jen server (funkce kalendar), nikdy aplikace.
create table if not exists public.calendar_links (
  id uuid primary key references auth.users(id) on delete cascade,
  google_token text, google_email text, google_calendar text,
  ics_key text unique,
  updated_at timestamptz not null default now()
);
alter table public.calendar_links add column if not exists google_drive boolean not null default false;
alter table public.calendar_links enable row level security;
revoke all on public.calendar_links from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_links to service_role;
grant select on public.tasks, public.group_members to service_role;

-- Klíče widgetů v telefonech. Ukládá se jen otisk, samotný klíč zná jen telefon.
create table if not exists public.widget_keys (
  hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.widget_keys enable row level security;
revoke all on public.widget_keys from public, anon, authenticated;
grant select, insert, delete on public.widget_keys to service_role;
grant select, insert, update on public.tasks to service_role;
grant select on public.groups to service_role;

-- Adresa pro asistenty (Claude, ChatGPT, Gemini). Každý má nejvýš jednu a ukládá se jen její otisk.
create table if not exists public.ai_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hash text not null unique,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.ai_keys enable row level security;
revoke all on public.ai_keys from public, anon, authenticated;
grant select, insert, update, delete on public.ai_keys to service_role;
grant select on public.user_settings to service_role;
