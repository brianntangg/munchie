-- Moderation (#37): members report posts and comments; moderators review reports and remove content.
-- Moderators are the team for now, added by hand (see docs/ops/RUNBOOK.md):
--   insert into private.moderators (user_id) select id from auth.users where email = '<vanderbilt email>';
-- Reported posts are not hidden automatically: a moderator decides. Removing a post deletes it, with its photo rows,
-- likes, comments and reports; its files are then unused and the daily upload cleanup removes them (#38).
create table private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create function private.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.moderators where user_id = (select auth.uid()));
$$;

-- So the app knows whether to show the moderation screen.
create function public.is_moderator() returns boolean
language sql stable set search_path = '' as $$ select private.is_moderator(); $$;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 1 and 280),
  created_at timestamptz not null default now(),
  -- A report is about exactly one post or one comment.
  constraint reports_one_target check (num_nonnulls(post_id, comment_id) = 1),
  -- A member can report the same post or comment only once.
  constraint reports_once_per_post unique (reporter_id, post_id),
  constraint reports_once_per_comment unique (reporter_id, comment_id)
);
create index reports_created on public.reports (created_at);
create index reports_comment on public.reports (comment_id);
-- Removing a post deletes its reports by post_id, which the unique (reporter_id, post_id) index can't serve.
create index reports_post on public.reports (post_id);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant insert (post_id, comment_id, reason) on public.reports to authenticated;
grant select, delete on public.reports to authenticated;

-- Members report as themselves; only moderators see reports, and they dismiss one by deleting it.
create policy members_report_as_self on public.reports for insert to authenticated
with check ((select private.is_member()) and reporter_id = (select auth.uid()));
create policy moderators_read_reports on public.reports for select to authenticated
using ((select private.is_moderator()));
create policy moderators_dismiss_reports on public.reports for delete to authenticated
using ((select private.is_moderator()));

-- Moderators can remove any post or comment.
grant delete on public.posts to authenticated;
create policy moderators_remove_posts on public.posts for delete to authenticated
using ((select private.is_moderator()));
create policy moderators_remove_comments on public.comments for delete to authenticated
using ((select private.is_moderator()));
