-- Menu sync time: the sync can record it, members can read it but never change it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select col_type_is('public', 'dining_halls', 'menus_updated_at', 'timestamp with time zone',
  'Halls record when their menu was last synced, with the time zone');
select col_is_null('public', 'dining_halls', 'menus_updated_at', 'A hall that was never synced has no sync time');

set local role service_role;
select lives_ok($$update public.dining_halls set menus_updated_at = '2026-12-06 06:30:00+00' where id = '10000000-0000-4000-8000-000000000001'$$,
  'The menu sync (service role) can record the sync time');
reset role;

insert into auth.users(id, email, email_confirmed_at) values
('94000000-0000-4000-8000-000000000011', 'sync-verified@vanderbilt.edu', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '94000000-0000-4000-8000-000000000011', true);
select is((select menus_updated_at from public.dining_halls where id = '10000000-0000-4000-8000-000000000001'),
  '2026-12-06 06:30:00+00'::timestamptz, 'Members can read when a menu was synced');
select throws_ok($$update public.dining_halls set menus_updated_at = now() where id = '10000000-0000-4000-8000-000000000001'$$,
  '42501', 'permission denied for table dining_halls', 'Members cannot change the sync time');

set local role anon;
select throws_ok($$select menus_updated_at from public.dining_halls$$,
  '42501', 'permission denied for table dining_halls', 'Signed-out users cannot read the sync time');

select * from finish();
rollback;
