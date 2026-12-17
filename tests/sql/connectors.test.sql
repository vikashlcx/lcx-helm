-- Checks the rules in supabase/migrations/0002_connectors.sql (Claude connector and Slack app).
\set ON_ERROR_STOP on
reset role;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
-- start from known roles (the earlier checks change some)
update members set role='viewer' where user_id='00000000-0000-0000-0000-00000000000c';
update members set role='member' where user_id='00000000-0000-0000-0000-00000000000b';

-- a member saves through the connector: the change lands, and the audit log names them and the source
select public.helm_save('00000000-0000-0000-0000-00000000000b', 'slack', 'issues', 'lib-900', '{"title":"from slack"}', true);
select pg_temp.check((select data->>'title' from docs where coll='issues' and id='lib-900') = 'from slack', 'connector saves for a member');
select pg_temp.check(exists(select 1 from audit_log where id='lib-900' and by_user='00000000-0000-0000-0000-00000000000b' and via='slack'), 'audit log records who and where from');
select pg_temp.check((select updated_by from docs where coll='issues' and id='lib-900') = '00000000-0000-0000-0000-00000000000b', 'item shows who last changed it');

-- creating twice with the same key is refused, so two people never get the same item key
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000b', 'claude', 'issues', 'lib-900', '{}', true);
  raise exception 'FAILED: duplicate key allowed';
exception when unique_violation then raise notice 'ok: a taken item key is refused'; end $$;

-- the same role rules as the app
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000c', 'claude', 'issues', 'lib-901', '{}', false);
  raise exception 'FAILED: viewer could write';
exception when insufficient_privilege then raise notice 'ok: viewers cannot change items through Claude or Slack'; end $$;
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000d', 'slack', 'issues', 'lib-902', '{}', false);
  raise exception 'FAILED: disabled account could write';
exception when insufficient_privilege then raise notice 'ok: disabled accounts cannot act'; end $$;
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000e', 'slack', 'issues', 'lib-903', '{}', false);
  raise exception 'FAILED: someone without an account could write';
exception when insufficient_privilege then raise notice 'ok: people without an account cannot act'; end $$;
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000b', 'slack', 'meta', 'slack', '{}', false);
  raise exception 'FAILED: member changed settings';
exception when insufficient_privilege then raise notice 'ok: only admins change settings'; end $$;
select public.helm_save('00000000-0000-0000-0000-00000000000a', 'slack', 'meta', 'slack', '{"channels":{}}', false);
select pg_temp.check(exists(select 1 from docs where coll='meta' and id='slack'), 'admins can connect Slack channels');

-- people signed in to the app can't use the server-only parts
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false),
       set_config('request.jwt.claims', '{"aal":"aal2"}', false);
do $$ begin
  perform public.helm_save('00000000-0000-0000-0000-00000000000a', 'x', 'issues', 'lib-904', '{}', false);
  raise exception 'FAILED: the app could call helm_save';
exception when insufficient_privilege then raise notice 'ok: the app cannot act as someone else'; end $$;
do $$ begin
  perform 1 from public.slack_users;
  raise exception 'FAILED: the app could read Slack links';
exception when insufficient_privilege then raise notice 'ok: Slack links are server only'; end $$;
do $$ begin
  perform 1 from public.helm_settings;
  raise exception 'FAILED: the app could read settings';
exception when insufficient_privilege then raise notice 'ok: server settings are hidden from the app'; end $$;

-- saving in the app still works with the notification triggers in place
update public.docs set data = '{"title":"edited in app"}' where coll='issues' and id='t-1';
select pg_temp.check((select data->>'title' from docs where coll='issues' and id='t-1') = 'edited in app', 'app saves still work with notifications on');
reset role;
select pg_temp.check((select count(*) from helm_settings where key='notify_secret') = 1, 'a notification secret is created');

-- changes reach the notify function; big batches (imports) don't flood Slack
create schema if not exists net;
create table if not exists net.sent (url text, body jsonb, headers jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb) returns bigint
  language sql as $$ insert into net.sent values (url, body, headers); select 1::bigint $$;
insert into helm_settings values ('notify_url', 'https://example.supabase.co/functions/v1/helm-notify') on conflict (key) do update set value = excluded.value;
select public.helm_save('00000000-0000-0000-0000-00000000000b', 'slack', 'issues', 'lib-900', '{"title":"from slack","status":"Done"}', false);
select pg_temp.check((select count(*) from net.sent) = 1, 'a change is sent to the notify function');
select pg_temp.check((select body->'events'->0->'old'->>'title' from net.sent) = 'from slack' and (select body->>'via' from net.sent) = 'slack'
  and (select body->>'by' from net.sent) = '00000000-0000-0000-0000-00000000000b', 'it carries the before and after, who, and the source');
select pg_temp.check((select headers->>'x-helm-secret' from net.sent) = (select value from helm_settings where key='notify_secret'), 'it is signed with the secret');
delete from net.sent;
insert into docs (coll, id, data) select 'issues', 'bulk-' || g, '{}' from generate_series(1, 6) g;
select pg_temp.check((select count(*) from net.sent) = 0, 'an import of many items sends nothing');
update docs set data = '{"x":1}' where coll = 'meta';
select pg_temp.check((select count(*) from net.sent) = 0, 'settings changes are not sent');
update docs set data = data || '{"title":"renamed only"}' where coll = 'issues' and id = 'lib-900';
select pg_temp.check((select count(*) from net.sent) = 0, 'edits nobody needs to hear about are not sent');
update docs set data = data || '{"owners":["Admin"]}' where coll = 'issues' and id = 'lib-900';
select pg_temp.check((select count(*) from net.sent) = 1, 'a new assignee is sent');
