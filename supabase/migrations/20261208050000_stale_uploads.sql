-- Upload cleanup (#38): photos that never became part of a post. The app removes a failed upload when it can;
-- this finds the ones left behind when the app closed or crashed mid-post.
-- Only uploads older than min_age_hours are listed, so a post being written right now keeps its photos.
-- For the scheduled cleanup job, which uses the service role key; members cannot call it.
-- Merged as 20261208020000, after posting_windows (030000) had already reached staging, so `db push` refused it.
-- Renamed to run last; `create or replace` keeps it harmless on local databases that applied the old name.
create or replace function public.stale_uploads(min_age_hours integer default 24, max_results integer default 1000)
returns setof text
language sql stable set search_path = '' as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'food-photos'
    and o.created_at < now() - make_interval(hours => greatest(min_age_hours, 0))
    and not exists (select 1 from public.posts p where p.photo_path = o.name)
    and not exists (select 1 from public.post_photos pp where pp.photo_path = o.name)
  order by o.created_at
  limit greatest(max_results, 0);
$$;
revoke all on function public.stale_uploads(integer, integer) from public, anon, authenticated;
grant execute on function public.stale_uploads(integer, integer) to service_role;
