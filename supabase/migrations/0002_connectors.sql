-- LCX Helm: Claude connector and Slack app
-- Lets the server act for a signed-in person (same role rules, same audit log),
-- links Slack people to their Helm accounts, and sends changes to Slack.
-- Safe to run more than once.

-- ---------- audit: where a change came from ----------
alter table public.audit_log add column if not exists via text;

create or replace function public.touch_doc() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := nullif(current_setting('helm.via', true), '');
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(by_user, action, coll, id, via) values (auth.uid(), 'delete', old.coll, old.id, v);
    return old;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  insert into public.audit_log(by_user, action, coll, id, via) values (auth.uid(), lower(tg_op), new.coll, new.id, v);
  return new;
end $$;

-- ---------- acting for a person ----------
-- Used only by the Claude connector and the Slack app (service role). It applies the
-- same rules as the app: active account needed; viewers can't write; only admins
-- change workspaces and settings. The audit log records the person and the source.
create or replace function public.helm_save(p_actor uuid, p_via text, p_coll text, p_id text, p_data jsonb, p_insert boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from public.members where user_id = p_actor and active;
  if r is null then
    raise exception 'No active LCX Helm account' using errcode = '42501';
  end if;
  if not (r = 'admin' or (r = 'member' and p_coll not in ('meta', 'projects'))) then
    raise exception 'Your role in LCX Helm can''t make this change' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('helm.via', coalesce(p_via, ''), true);
  if p_insert then
    insert into public.docs (coll, id, data) values (p_coll, p_id, p_data);
  else
    insert into public.docs (coll, id, data) values (p_coll, p_id, p_data)
      on conflict (coll, id) do update set data = excluded.data;
  end if;
end $$;
revoke all on function public.helm_save(uuid, text, text, text, jsonb, boolean) from public, anon, authenticated;
do $$ begin
  grant execute on function public.helm_save(uuid, text, text, text, jsonb, boolean) to service_role;
exception when undefined_object then null; end $$;

-- ---------- Slack people ----------
create table if not exists public.slack_users (
  slack_user text primary key,
  user_id    uuid references auth.users(id) on delete cascade,
  email      text,
  linked_at  timestamptz not null default now()
);
alter table public.slack_users enable row level security;   -- no policies: server only
revoke all on public.slack_users from anon, authenticated;

-- ---------- settings the server keeps ----------
create table if not exists public.helm_settings (
  key   text primary key,
  value text not null
);
alter table public.helm_settings enable row level security; -- no policies: server only
revoke all on public.helm_settings from anon, authenticated;
insert into public.helm_settings (key, value)
  values ('notify_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (key) do nothing;

-- ---------- sending changes to Slack ----------
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is not available here, so Slack notifications stay off';
end $$;

-- Sends one batch of changes to the helm-notify function: new items and comments,
-- status and assignee changes, and releases. Big batches (imports,
-- bulk edits) are skipped so a channel isn't flooded. Never blocks a save.
create or replace function public.helm_send(p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  if p_events is null or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 5 then return; end if;
  select value into u from public.helm_settings where key = 'notify_url';
  if u is null or to_regnamespace('net') is null then return; end if;
  select value into s from public.helm_settings where key = 'notify_secret';
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using u,
          jsonb_build_object('events', p_events, 'by', auth.uid(), 'via', nullif(current_setting('helm.via', true), '')),
          jsonb_build_object('Content-Type', 'application/json', 'x-helm-secret', s);
exception when others then
  raise warning 'helm_send: %', sqlerrm;
end $$;

create or replace function public.docs_notify_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.helm_send((
    select jsonb_agg(jsonb_build_object('op', 'insert', 'coll', n.coll, 'id', n.id, 'new', n.data - 'history'))
    from nt n where n.coll in ('issues', 'comments')));
  return null;
end $$;

create or replace function public.docs_notify_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.helm_send((
    select jsonb_agg(jsonb_build_object('op', 'update', 'coll', n.coll, 'id', n.id, 'new', n.data - 'history', 'old', o.data - 'history'))
    from nt n join ot o using (coll, id)
    where (n.coll = 'issues' and (n.data -> 'status' is distinct from o.data -> 'status'
                                  or n.data -> 'owners' is distinct from o.data -> 'owners'
                                  or n.data -> 'owner' is distinct from o.data -> 'owner'))
       or (n.coll = 'projects' and n.data -> 'versions' is distinct from o.data -> 'versions')));
  return null;
end $$;

drop trigger if exists docs_notify_ins on public.docs;
create trigger docs_notify_ins after insert on public.docs
  referencing new table as nt for each statement execute function public.docs_notify_insert();
drop trigger if exists docs_notify_upd on public.docs;
create trigger docs_notify_upd after update on public.docs
  referencing old table as ot new table as nt for each statement execute function public.docs_notify_update();
