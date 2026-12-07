-- Average dish and hall ratings in one query each (#30), instead of reading every score per dish.
-- security_invoker makes the views run with the caller's rights, so the ratings and menu_items
-- row-level security still applies: only members can read them.
create view public.dish_ratings with (security_invoker = true) as
select menu_item_id, avg(score)::float8 as average, count(*)::int as rating_count
from public.ratings
group by menu_item_id;

-- A hall's average is over every rating of every dish it serves.
create view public.hall_ratings with (security_invoker = true) as
select m.dining_hall_id, avg(r.score)::float8 as average, count(*)::int as rating_count
from public.ratings r
join public.menu_items m on m.id = r.menu_item_id
group by m.dining_hall_id;

revoke all on public.dish_ratings, public.hall_ratings from anon, authenticated;
grant select on public.dish_ratings, public.hall_ratings to authenticated;
