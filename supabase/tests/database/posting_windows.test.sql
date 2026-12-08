-- Meal posting windows: a post can only go to a hall that is serving (campus time, past-midnight shifts,
-- 30-minute grace period), the database enforces it, and members can read but not change the setting.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Monday 7 AM to 3 PM only, and a late-night shift Monday 6 PM to 2 AM.
create temp table week as select
  '{"Sunday":[],"Monday":[["07:00","15:00"]],"Tuesday":[],"Wednesday":[],"Thursday":[],"Friday":[],"Saturday":[]}'::jsonb as lunch,
  '{"Sunday":[],"Monday":[["18:00","02:00"]],"Tuesday":[],"Wednesday":[],"Thursday":[],"Friday":[],"Saturday":[]}'::jsonb as late;

-- 2026-12-07 is a Monday; campus time is UTC-6 in December.
select ok(private.hall_open_at((select lunch from week), '2026-12-07 12:00-06', 30), 'Open during a shift');
select ok(not private.hall_open_at((select lunch from week), '2026-12-07 06:59-06', 30), 'Closed before opening');
select ok(private.hall_open_at((select lunch from week), '2026-12-07 15:25-06', 30), 'Still open in the grace period after closing');
select ok(not private.hall_open_at((select lunch from week), '2026-12-07 15:31-06', 30), 'Closed once the grace period ends');
select ok(not private.hall_open_at((select lunch from week), '2026-12-07 15:10-06', 0), 'No grace period means closed at closing time');
select ok(not private.hall_open_at((select lunch from week), '2026-12-07 09:00Z', 30), 'Uses campus time, not UTC (9 AM UTC is 3 AM in Nashville)');
select ok(private.hall_open_at((select late from week), '2026-12-08 01:30-06', 0), 'A shift past midnight is open the next morning');
select ok(private.hall_open_at((select late from week), '2026-12-08 02:20-06', 30), 'Its grace period runs past its 2 AM close');
select ok(not private.hall_open_at((select late from week), '2026-12-08 03:00-06', 30), 'Closed after the late shift and grace period');
select ok(private.hall_open_at(null, now(), 30), 'A hall with no hours data is not blocked');

-- The database rejects posts to a closed hall when the rule is on.
insert into auth.users(id, email, email_confirmed_at) values ('99000000-0000-4000-8000-000000000001', 'window@vanderbilt.edu', now());
insert into public.profiles(id, display_name) values ('99000000-0000-4000-8000-000000000001', 'Window');
insert into public.dining_halls(id, name, hours) values
('99000000-0000-4000-8000-0000000000a1', 'Never Open',
 '{"Sunday":[],"Monday":[],"Tuesday":[],"Wednesday":[],"Thursday":[],"Friday":[],"Saturday":[]}'),
('99000000-0000-4000-8000-0000000000a2', 'Always Open',
 '{"Sunday":[["00:00","00:00"]],"Monday":[["00:00","00:00"]],"Tuesday":[["00:00","00:00"]],"Wednesday":[["00:00","00:00"]],"Thursday":[["00:00","00:00"]],"Friday":[["00:00","00:00"]],"Saturday":[["00:00","00:00"]]}');
update public.app_settings set enforce_posting_windows = true;

select throws_ok($$insert into public.posts (author_id, dining_hall_id, photo_path) values
  ('99000000-0000-4000-8000-000000000001', '99000000-0000-4000-8000-0000000000a1', '99000000-0000-4000-8000-000000000001/a.jpg')$$,
  '23514', 'This dining hall is closed right now. You can post to it once it opens.', 'A post to a closed hall is rejected');
select lives_ok($$insert into public.posts (id, author_id, dining_hall_id, photo_path) values
  ('99000000-0000-4000-8000-0000000000b2', '99000000-0000-4000-8000-000000000001', '99000000-0000-4000-8000-0000000000a2',
   '99000000-0000-4000-8000-000000000001/99000000-0000-4000-8000-0000000000b2.jpg')$$,
  'A post to an open hall is accepted');

-- Members read the setting (the app uses it to disable closed halls) but cannot change it.
set local role authenticated;
select set_config('request.jwt.claim.sub', '99000000-0000-4000-8000-000000000001', true);
select throws_ok($$update public.app_settings set enforce_posting_windows = false$$, '42501', null,
  'Members cannot turn the rule off');

select * from finish();
rollback;
