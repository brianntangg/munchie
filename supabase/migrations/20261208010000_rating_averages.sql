-- Average dish and hall ratings in one query each (#30), instead of reading every score per dish.
-- security_invoker makes the views run with the caller's rights, so the ratings and menu_items
-- row-level security still applies: only members can read them.
-- Each dish carries its hall, so a hall page can read its dishes' averages by hall instead of
-- listing every dish ID in the request (a large hall's IDs would not fit in a URL).
create view public.dish_ratings with (security_invoker = true) as
select r.menu_item_id, m.dining_hall_id, avg(r.score)::float8 as average, count(*)::int as rating_count
from public.ratings r
join public.menu_items m on m.id = r.menu_item_id
group by r.menu_item_id, m.dining_hall_id;

-- A hall's average is over every rating of every dish it serves.
create view public.hall_ratings with (security_invoker = true) as
select m.dining_hall_id, avg(r.score)::float8 as average, count(*)::int as rating_count
from public.ratings r
join public.menu_items m on m.id = r.menu_item_id
group by m.dining_hall_id;

revoke all on public.dish_ratings, public.hall_ratings from anon, authenticated;
grant select on public.dish_ratings, public.hall_ratings to authenticated;
