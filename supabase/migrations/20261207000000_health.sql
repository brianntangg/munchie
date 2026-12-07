-- Health check for the app server's /health endpoint. Calling it through the REST API proves the API can reach
-- Postgres. It reads no table and returns no member data, so anon may call it.
create function public.health() returns text
language sql stable set search_path = '' as $$
  select 'ok'::text;
$$;
revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
