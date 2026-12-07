-- Rating averages: the dish and hall views average and count every member's score,
-- include a new or changed score at once, and only members can read them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures, created as the table owner: three members, a new hall with two dishes.
insert into auth.users(id, email, email_confirmed_at) values
('97000000-0000-4000-8000-000000000001', 'avg-a@vanderbilt.edu', now()),
('97000000-0000-4000-8000-000000000002', 'avg-b@vanderbilt.edu', now()),
('97000000-0000-4000-8000-000000000003', 'avg-c@vanderbilt.edu', now());
insert into public.profiles(id, display_name) values
('97000000-0000-4000-8000-000000000001', 'A'),
('97000000-0000-4000-8000-000000000002', 'B'),
('97000000-0000-4000-8000-000000000003', 'C');
insert into public.dining_halls(id, name) values ('97000000-0000-4000-8000-0000000000a1', 'Average Hall');
insert into public.menu_items(id, dining_hall_id, name) values
('97000000-0000-4000-8000-0000000000d1', '97000000-0000-4000-8000-0000000000a1', 'Dish One'),
('97000000-0000-4000-8000-0000000000d2', '97000000-0000-4000-8000-0000000000a1', 'Dish Two');
insert into public.ratings(author_id, menu_item_id, score) values
('97000000-0000-4000-8000-000000000001', '97000000-0000-4000-8000-0000000000d1', 5),
('97000000-0000-4000-8000-000000000002', '97000000-0000-4000-8000-0000000000d1', 4),
('97000000-0000-4000-8000-000000000001', '97000000-0000-4000-8000-0000000000d2', 2);

set local role authenticated;
select set_config('request.jwt.claim.sub', '97000000-0000-4000-8000-000000000003', true);

select is((select average from public.dish_ratings where menu_item_id = '97000000-0000-4000-8000-0000000000d1'), 4.5::float8,
  'A dish average covers every member''s score');
select is((select rating_count from public.dish_ratings where menu_item_id = '97000000-0000-4000-8000-0000000000d1'), 2,
  'A dish counts its ratings');
select is((select count(*) from public.dish_ratings where menu_item_id = '97000000-0000-4000-8000-0000000000ff'), 0::bigint,
  'A dish nobody rated has no row');
select is((select count(*) from public.dish_ratings where dining_hall_id = '97000000-0000-4000-8000-0000000000a1'), 2::bigint,
  'A hall''s rated dishes can be read by hall');
select is((select round(average::numeric, 2) from public.hall_ratings where dining_hall_id = '97000000-0000-4000-8000-0000000000a1'), 3.67,
  'A hall average covers every rating of every dish it serves');
select is((select rating_count from public.hall_ratings where dining_hall_id = '97000000-0000-4000-8000-0000000000a1'), 3,
  'A hall counts every rating of its dishes');

-- Member C rates Dish Two; the averages include it at once.
insert into public.ratings(menu_item_id, score) values ('97000000-0000-4000-8000-0000000000d2', 5);
select is((select average from public.dish_ratings where menu_item_id = '97000000-0000-4000-8000-0000000000d2'), 3.5::float8,
  'A new score shows in the average right away');

select throws_ok($$insert into public.dish_ratings values ('97000000-0000-4000-8000-0000000000d1', '97000000-0000-4000-8000-0000000000a1', 5, 1)$$,
  '55000', null, 'Members cannot write to the averages: they are computed, read-only views');

reset role;
set local role anon;
select throws_ok($$select * from public.hall_ratings$$, '42501', null, 'Non-members cannot read the averages');

select * from finish();
rollback;
