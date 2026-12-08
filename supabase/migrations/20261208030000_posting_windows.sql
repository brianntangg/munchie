-- Meal posting windows (#32): posts can only go to a hall that is serving, so the feed shows what is available now.
-- Same rules as the app's src/lib/hours.ts: campus time (America/Chicago), shifts that end after midnight count as
-- open into the next morning, and a hall with no hours data is not blocked (we cannot say it is closed).
-- Posting stays open for posting_grace_minutes after a hall closes, so students can post after they finish eating.

-- One row of app-wide settings. Production keeps the rule on. seed.sql, and the staging deploy, turn it off so the
-- automated tests can post at any hour; tests that check the rule turn it on for themselves.
create table public.app_settings (
  id boolean primary key default true check (id),
  enforce_posting_windows boolean not null default true,
  posting_grace_minutes integer not null default 30 check (posting_grace_minutes between 0 and 240)
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
create policy members_read_settings on public.app_settings for select to authenticated using ((select private.is_member()));

-- True if a hall with these weekly hours takes posts at this moment.
create function private.hall_open_at(hours jsonb, at timestamptz, grace_minutes integer) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  days constant text[] := array['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  campus timestamp := at at time zone 'America/Chicago';
  day integer := extract(dow from campus)::integer;
  minute_of_day integer := extract(hour from campus)::integer * 60 + extract(minute from campus)::integer;
  shift jsonb;
  opens integer;
  closes integer;
begin
  if hours is null then return true; end if;
  -- Yesterday's shifts that (with the grace period) run past midnight are still open this morning.
  for shift in select value from jsonb_array_elements(coalesce(hours -> days[(day + 6) % 7 + 1], '[]')) loop
    opens := split_part(shift ->> 0, ':', 1)::integer * 60 + split_part(shift ->> 0, ':', 2)::integer;
    closes := split_part(shift ->> 1, ':', 1)::integer * 60 + split_part(shift ->> 1, ':', 2)::integer;
    if closes <= opens then closes := closes + 1440; end if;
    if closes + grace_minutes > 1440 and minute_of_day < closes + grace_minutes - 1440 then return true; end if;
  end loop;
  for shift in select value from jsonb_array_elements(coalesce(hours -> days[day + 1], '[]')) loop
    opens := split_part(shift ->> 0, ':', 1)::integer * 60 + split_part(shift ->> 0, ':', 2)::integer;
    closes := split_part(shift ->> 1, ':', 1)::integer * 60 + split_part(shift ->> 1, ':', 2)::integer;
    if closes <= opens then closes := closes + 1440; end if;
    if minute_of_day >= opens and minute_of_day < closes + grace_minutes then return true; end if;
  end loop;
  return false;
end;
$$;

-- Rejects a new post to a closed hall, so the rule holds even if the app is bypassed.
create function private.require_open_hall() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  settings public.app_settings;
begin
  select * into settings from public.app_settings;
  if settings.enforce_posting_windows and not private.hall_open_at(
    (select hours from public.dining_halls where id = new.dining_hall_id), now(), settings.posting_grace_minutes
  ) then
    raise exception 'This dining hall is closed right now. You can post to it once it opens.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger posts_require_open_hall before insert on public.posts
for each row execute function private.require_open_hall();
