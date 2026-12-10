-- Checks the access rules in supabase/migrations/0001_init.sql.
-- Each block stops the run with a clear message if a rule is wrong.
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com'),
  ('00000000-0000-0000-0000-00000000000d', 'gone@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'nobody@example.com');
insert into public.members (user_id, email, name, role, active) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@example.com', 'Admin', 'admin', true),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com', 'Member', 'member', true),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com', 'Viewer', 'viewer', true),
  ('00000000-0000-0000-0000-00000000000d', 'gone@example.com', 'Gone', 'member', false);
insert into public.docs (coll, id, data) values
  ('issues', 't-1', '{"title":"x"}'), ('meta', 'team', '{}'),
  ('comments', 'c-own', '{"by":"00000000-0000-0000-0000-00000000000b"}'),
  ('comments', 'c-other', '{"by":"someone-else"}');

-- act as a person: letter a/b/c/d/e and two-factor level
create or replace function pg_temp.as_user(who text, aal text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || who, false),
         set_config('request.jwt.claims', json_build_object('aal', aal)::text, false);
$$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- reading
set role authenticated;
select pg_temp.as_user('a', 'aal2'); select pg_temp.check((select count(*) from docs) = 4, 'admin with two-factor reads everything');
select pg_temp.as_user('a', 'aal1'); select pg_temp.check((select count(*) from docs) = 0, 'no data before the two-factor step');
select pg_temp.check((select count(*) from members) = 1, 'before two-factor you only see your own account');
select pg_temp.as_user('c', 'aal2'); select pg_temp.check((select count(*) from docs) = 4, 'viewer reads everything');
select pg_temp.as_user('d', 'aal2'); select pg_temp.check((select count(*) from docs) = 0, 'disabled account reads nothing');
select pg_temp.as_user('e', 'aal2'); select pg_temp.check((select count(*) from docs) = 0, 'signed in without an account reads nothing');

-- writing
select pg_temp.as_user('b', 'aal2');
insert into docs (coll, id, data) values ('issues', 't-2', '{}');
select pg_temp.check(exists (select 1 from docs where id = 't-2'), 'member creates a work item');
do $$ begin insert into docs (coll, id, data) values ('projects', 'p2', '{}'); raise exception 'FAILED: member changed space settings';
exception when insufficient_privilege then raise notice 'ok: member cannot change space settings'; end $$;
update docs set data = '{"x":1}' where coll = 'meta';
select pg_temp.check((select data from docs where coll = 'meta' and id = 'team') = '{}'::jsonb, 'member cannot change the team list');
delete from docs where coll = 'issues';
select pg_temp.check((select count(*) from docs where coll = 'issues') = 2, 'member cannot delete work items');
delete from docs where coll = 'comments';
select pg_temp.check((select count(*) from docs where coll = 'comments') = 1, 'member deletes only their own comment');
update members set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check((select role from members where user_id = '00000000-0000-0000-0000-00000000000b') = 'member', 'member cannot make themselves admin');

select pg_temp.as_user('c', 'aal2');
do $$ begin insert into docs (coll, id, data) values ('issues', 't-3', '{}'); raise exception 'FAILED: viewer wrote';
exception when insufficient_privilege then raise notice 'ok: viewer cannot write'; end $$;

select pg_temp.as_user('b', 'aal1');
do $$ begin insert into docs (coll, id, data) values ('issues', 't-4', '{}'); raise exception 'FAILED: wrote before two-factor';
exception when insufficient_privilege then raise notice 'ok: no writing before two-factor'; end $$;

select pg_temp.as_user('a', 'aal2');
insert into docs (coll, id, data) values ('projects', 'p2', '{}');
select pg_temp.check(exists (select 1 from docs where coll = 'projects'), 'admin changes space settings');
update members set role = 'member' where user_id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select role from members where user_id = '00000000-0000-0000-0000-00000000000c') = 'member', 'admin changes a role');
do $$ begin update members set role = 'member' where user_id = '00000000-0000-0000-0000-00000000000a'; raise exception 'FAILED: last admin demoted';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if; raise notice 'ok: the last admin cannot be demoted'; end $$;
do $$ begin perform count(*) from audit_log; raise exception 'FAILED: app read the audit log';
exception when insufficient_privilege then raise notice 'ok: audit log is hidden from the app'; end $$;

reset role;
select pg_temp.check((select count(*) from audit_log where by_user = '00000000-0000-0000-0000-00000000000b') >= 1, 'changes are written to the audit log with who made them');
\echo 'All access-rule checks passed'
