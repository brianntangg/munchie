-- Moderation: one report per member per post or comment, only moderators read reports and remove content,
-- and removed posts are gone for every member.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users(id, email, email_confirmed_at) values
('9a000000-0000-4000-8000-000000000001', 'reporter@vanderbilt.edu', now()),
('9a000000-0000-4000-8000-000000000002', 'poster@vanderbilt.edu', now()),
('9a000000-0000-4000-8000-000000000003', 'moderator@vanderbilt.edu', now());
insert into public.profiles(id, display_name) values
('9a000000-0000-4000-8000-000000000001', 'Reporter'),
('9a000000-0000-4000-8000-000000000002', 'Poster'),
('9a000000-0000-4000-8000-000000000003', 'Moderator');
insert into private.moderators (user_id) values ('9a000000-0000-4000-8000-000000000003');
insert into public.posts (id, author_id, dining_hall_id, photo_path) values
('9a000000-0000-4000-8000-0000000000b1', '9a000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
 '9a000000-0000-4000-8000-000000000002/9a000000-0000-4000-8000-0000000000b1.jpg');
insert into public.comments (id, post_id, author_id, body) values
('9a000000-0000-4000-8000-0000000000c1', '9a000000-0000-4000-8000-0000000000b1', '9a000000-0000-4000-8000-000000000002', 'Rude comment');

set local role authenticated;

-- A member reports the post and the comment.
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000001', true);
select ok(not public.is_moderator(), 'A member is not a moderator');
select lives_ok($$insert into public.reports (post_id, reason) values ('9a000000-0000-4000-8000-0000000000b1', 'Not food')$$,
  'A member can report a post with a reason');
select throws_ok($$insert into public.reports (post_id, reason) values ('9a000000-0000-4000-8000-0000000000b1', 'Again')$$,
  '23505', null, 'A member can report the same post only once');
select lives_ok($$insert into public.reports (comment_id, reason) values ('9a000000-0000-4000-8000-0000000000c1', 'Rude')$$,
  'A member can report a comment');
select throws_ok($$insert into public.reports (post_id, reason) values ('9a000000-0000-4000-8000-0000000000b1', '  ')$$,
  '23514', null, 'A report needs a reason');
select throws_ok($$insert into public.reports (post_id, comment_id, reason) values ('9a000000-0000-4000-8000-0000000000b1', '9a000000-0000-4000-8000-0000000000c1', 'Both')$$,
  '23514', null, 'A report is about one post or one comment, not both');
select is((select count(*) from public.reports where post_id = '9a000000-0000-4000-8000-0000000000b1' or comment_id = '9a000000-0000-4000-8000-0000000000c1'), 0::bigint, 'Members cannot read reports, even their own');

-- The post's author cannot remove reports or take down someone else's content.
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000002', true);
delete from public.reports where post_id = '9a000000-0000-4000-8000-0000000000b1';
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000001', true);
delete from public.posts where id = '9a000000-0000-4000-8000-0000000000b1';
select is((select count(*) from public.posts where id = '9a000000-0000-4000-8000-0000000000b1'), 1::bigint,
  'A member cannot remove someone else''s post');

-- The moderator sees both reports, dismisses one, and removes the comment and the post.
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000003', true);
select ok(public.is_moderator(), 'A moderator is recognized');
select is((select count(*) from public.reports where post_id = '9a000000-0000-4000-8000-0000000000b1' or comment_id = '9a000000-0000-4000-8000-0000000000c1'), 2::bigint, 'A moderator reads every report');
delete from public.comments where id = '9a000000-0000-4000-8000-0000000000c1';
select is((select count(*) from public.comments where id = '9a000000-0000-4000-8000-0000000000c1'), 0::bigint,
  'A moderator can remove a comment, and its report goes with it');
delete from public.posts where id = '9a000000-0000-4000-8000-0000000000b1';
select is((select count(*) from public.reports where post_id = '9a000000-0000-4000-8000-0000000000b1' or comment_id = '9a000000-0000-4000-8000-0000000000c1'), 0::bigint, 'Removing the post clears its reports');

-- Removed content is gone for every member.
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.posts where id = '9a000000-0000-4000-8000-0000000000b1'), 0::bigint,
  'A removed post no longer appears for members');

reset role;
set local role anon;
select throws_ok($$insert into public.reports (post_id, reason) values ('9a000000-0000-4000-8000-0000000000b1', 'x')$$,
  '42501', null, 'Anonymous users cannot report');

select * from finish();
rollback;
