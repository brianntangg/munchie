-- Upload cleanup: only photos with no post that are older than the cutoff are listed,
-- and only the service role can ask.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users(id, email, email_confirmed_at) values
('98000000-0000-4000-8000-000000000001', 'uploader@vanderbilt.edu', now());
insert into public.profiles(id, display_name) values ('98000000-0000-4000-8000-000000000001', 'Uploader');
-- Three files: an old one with no post, a recent one with no post, and an old one used by a post.
insert into storage.objects (bucket_id, name, created_at) values
('food-photos', '98000000-0000-4000-8000-000000000001/old-unused.jpg', now() - interval '2 days'),
('food-photos', '98000000-0000-4000-8000-000000000001/recent-unused.jpg', now() - interval '1 hour'),
('food-photos', '98000000-0000-4000-8000-000000000001/98000000-0000-4000-8000-0000000000b1.jpg', now() - interval '2 days');
insert into public.posts (id, author_id, dining_hall_id, photo_path) values
('98000000-0000-4000-8000-0000000000b1', '98000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
 '98000000-0000-4000-8000-000000000001/98000000-0000-4000-8000-0000000000b1.jpg');

set local role service_role;
select ok('98000000-0000-4000-8000-000000000001/old-unused.jpg' in (select public.stale_uploads(24)),
  'An old photo with no post is listed');
select ok('98000000-0000-4000-8000-000000000001/recent-unused.jpg' not in (select public.stale_uploads(24)),
  'A recent photo with no post is kept, so uploads in progress survive');
select ok('98000000-0000-4000-8000-000000000001/98000000-0000-4000-8000-0000000000b1.jpg' not in (select public.stale_uploads(0)),
  'A photo used by a post is never listed, however old');
select ok('98000000-0000-4000-8000-000000000001/recent-unused.jpg' in (select public.stale_uploads(0)),
  'With no minimum age, recent unused photos are listed too');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '98000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.stale_uploads(0)$$, '42501', null, 'Members cannot list or clean up uploads');
reset role;
set local role anon;
select throws_ok($$select public.stale_uploads(0)$$, '42501', null, 'Anonymous callers cannot either');

select * from finish();
rollback;
