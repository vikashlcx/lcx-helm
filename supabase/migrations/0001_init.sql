-- LCX Helm: database, roles and security rules
-- Run once on a new Supabase project (SQL editor, or `supabase db push`).

-- ---------- accounts ----------
-- One row per person who can sign in. Accounts are created only by an admin invite
-- (the admin-users function). Public sign-up is switched off in Supabase settings.
create table if not exists public.members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null unique,
  name       text not null,
  role       text not null default 'member' check (role in ('admin','member','viewer')),
  active     boolean not null default true,
  invited_by uuid,
  created_at timestamptz not null default now()
);

-- ---------- work data ----------
-- Every record the app keeps (work items, sprints, comments, filters, dashboards ...)
-- lives here as a JSON document, grouped by collection.
create table if not exists public.docs (
  coll       text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (coll, id)
);
create index if not exists docs_updated_idx on public.docs (coll, updated_at desc);
create index if not exists docs_data_gin on public.docs using gin (data jsonb_path_ops);
-- full old row on delete, so live updates can tell every browser which record went
alter table public.docs replica identity full;

-- Who changed what, kept for audit. Not readable from the app; query it from the dashboard.
create table if not exists public.audit_log (
  at      timestamptz not null default now(),
  by_user uuid,
  action  text not null,
  coll    text,
  id      text
);
create index if not exists audit_at_idx on public.audit_log (at desc);

-- ---------- helpers ----------
-- Role of the signed-in person, or null when they have no active account.
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where user_id = auth.uid() and active
$$;

-- True once the person has passed the two-factor step in this session.
create or replace function public.mfa_ok() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

create or replace function public.can_write(c text) returns boolean
language sql stable as $$
  select public.mfa_ok() and (
    public.app_role() = 'admin'
    or (public.app_role() = 'member' and c not in ('meta','projects'))
  )
$$;

create or replace function public.touch_doc() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(by_user, action, coll, id) values (auth.uid(), 'delete', old.coll, old.id);
    return old;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  insert into public.audit_log(by_user, action, coll, id) values (auth.uid(), lower(tg_op), new.coll, new.id);
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update or delete on public.docs
  for each row execute function public.touch_doc();

-- Admins cannot demote or deactivate the last active admin.
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active) then
    if (select count(*) from public.members where role = 'admin' and active and user_id <> old.user_id) = 0 then
      raise exception 'There must be at least one active admin';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists members_keep_admin on public.members;
create trigger members_keep_admin before update on public.members
  for each row execute function public.keep_one_admin();

-- ---------- row level security ----------
alter table public.members   enable row level security;
alter table public.docs      enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists members_read_self on public.members;
create policy members_read_self on public.members for select to authenticated
  using (user_id = auth.uid());
drop policy if exists members_read_team on public.members;
create policy members_read_team on public.members for select to authenticated
  using (public.mfa_ok() and public.app_role() is not null);
drop policy if exists members_admin_update on public.members;
create policy members_admin_update on public.members for update to authenticated
  using (public.mfa_ok() and public.app_role() = 'admin')
  with check (public.mfa_ok() and public.app_role() = 'admin');
-- inserts and deletes of members only happen through the admin-users function (service role)

drop policy if exists docs_read on public.docs;
create policy docs_read on public.docs for select to authenticated
  using (public.mfa_ok() and public.app_role() is not null);
drop policy if exists docs_insert on public.docs;
create policy docs_insert on public.docs for insert to authenticated
  with check (public.can_write(coll));
drop policy if exists docs_update on public.docs;
create policy docs_update on public.docs for update to authenticated
  using (public.can_write(coll)) with check (public.can_write(coll));
drop policy if exists docs_delete on public.docs;
-- members can remove their own comments, filters and the like; only admins delete work items and sprints
create policy docs_delete on public.docs for delete to authenticated
  using (public.can_write(coll) and (public.app_role() = 'admin'
    or (coll not in ('issues','sprints','comments'))
    or (coll = 'comments' and data ->> 'by' = auth.uid()::text)));
-- audit_log: no policies, so the app cannot read or write it directly

revoke all on public.docs, public.members, public.audit_log from anon;
grant select, insert, update, delete on public.docs to authenticated;
grant select, update on public.members to authenticated;

-- ---------- live updates ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.docs; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.members; exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------- attachments ----------
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
      values ('attachments', 'attachments', false, 33554432)
      on conflict (id) do update set public = false, file_size_limit = 33554432;

    drop policy if exists att_read on storage.objects;
    create policy att_read on storage.objects for select to authenticated
      using (bucket_id = 'attachments' and public.mfa_ok() and public.app_role() is not null);
    drop policy if exists att_write on storage.objects;
    create policy att_write on storage.objects for insert to authenticated
      with check (bucket_id = 'attachments' and public.mfa_ok() and public.app_role() in ('admin','member'));
    drop policy if exists att_delete on storage.objects;
    create policy att_delete on storage.objects for delete to authenticated
      using (bucket_id = 'attachments' and public.mfa_ok() and public.app_role() = 'admin');
  end if;
end $$;
