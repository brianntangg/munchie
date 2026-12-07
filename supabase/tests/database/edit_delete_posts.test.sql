-- Editing and deleting posts: only the author can change a caption or delete a post, the caption
-- limit still holds, and deleting a post removes its photo rows, likes and comments.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixtures, created as the table owner.
insert into auth.users(id, email, email_confirmed_at) values
('96000000-0000-4000-8000-000000000001', 'author@vanderbilt.edu', now()),
('96000000-0000-4000-8000-000000000002', 'other@vanderbilt.edu', now());
insert into public.profiles(id, display_name) values
('96000000-0000-4000-8000-000000000001', 'Author'),
('96000000-0000-4000-8000-000000000002', 'Other');
insert into public.posts (id, author_id, dining_hall_id, photo_path, caption) values
('96000000-0000-4000-8000-0000000000b1', '96000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
 '96000000-0000-4000-8000-000000000001/96000000-0000-4000-8000-0000000000b1.jpg', 'Original'),
('96000000-0000-4000-8000-0000000000b2', '96000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
 '96000000-0000-4000-8000-000000000001/96000000-0000-4000-8000-0000000000b2.jpg', 'Keep me');
insert into public.likes (post_id, author_id) values ('96000000-0000-4000-8000-0000000000b1', '96000000-0000-4000-8000-000000000002');
insert into public.comments (post_id, author_id, body) values ('96000000-0000-4000-8000-0000000000b1', '96000000-0000-4000-8000-000000000002', 'Nice');

set local role authenticated;

-- Another member cannot edit or delete the author's post: the rows are simply not matched.
select set_config('request.jwt.claim.sub', '96000000-0000-4000-8000-000000000002', true);
update public.posts set caption = 'Hijacked' where id = '96000000-0000-4000-8000-0000000000b1';
delete from public.posts where id = '96000000-0000-4000-8000-0000000000b2';
select set_config('request.jwt.claim.sub', '96000000-0000-4000-8000-000000000001', true);
select is((select caption from public.posts where id = '96000000-0000-4000-8000-0000000000b1'), 'Original',
  'Another member cannot change the caption');
select is((select count(*) from public.posts where id = '96000000-0000-4000-8000-0000000000b2'), 1::bigint,
  'Another member cannot delete the post');

-- The author edits the caption.
select lives_ok($$update public.posts set caption = 'Edited' where id = '96000000-0000-4000-8000-0000000000b1'$$,
  'The author can edit the caption');
select is((select caption from public.posts where id = '96000000-0000-4000-8000-0000000000b1'), 'Edited',
  'The new caption is saved');
select throws_ok($$update public.posts set caption = repeat('x', 281) where id = '96000000-0000-4000-8000-0000000000b1'$$,
  '23514', null, 'The 280-character caption limit still applies');
select throws_ok($$update public.posts set dining_hall_id = '10000000-0000-4000-8000-000000000002' where id = '96000000-0000-4000-8000-0000000000b1'$$,
  '42501', null, 'Only the caption can be edited');
select throws_ok($$update public.posts set author_id = '96000000-0000-4000-8000-000000000002' where id = '96000000-0000-4000-8000-0000000000b1'$$,
  '42501', null, 'The author cannot hand the post to someone else');

-- The author deletes the post; its photo rows, likes and comments go with it.
select lives_ok($$delete from public.posts where id = '96000000-0000-4000-8000-0000000000b1'$$, 'The author can delete the post');
select is((select count(*) from public.posts where id = '96000000-0000-4000-8000-0000000000b1'), 0::bigint, 'The post is gone');
select is((select count(*) from public.post_photos where post_id = '96000000-0000-4000-8000-0000000000b1'), 0::bigint,
  'Its photo rows are gone');
reset role;
select is((select count(*) from public.likes where post_id = '96000000-0000-4000-8000-0000000000b1')
  + (select count(*) from public.comments where post_id = '96000000-0000-4000-8000-0000000000b1'), 0::bigint,
  'Its likes and comments are gone');

select * from finish();
rollback;
