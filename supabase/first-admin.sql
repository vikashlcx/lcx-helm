-- Makes an existing sign-in into an LCX Helm admin.
-- First create the user in Supabase: Authentication > Users > Add user > Create new user
-- (tick "Auto Confirm User"). Then change the email and name below and run this in the SQL Editor.
insert into public.members (user_id, email, name, role, active)
select id, email, 'Vikash Kumar Das', 'admin', true
from auth.users
where email = 'vikash@lcx.com'
on conflict (user_id) do update set role = 'admin', active = true, name = excluded.name;
