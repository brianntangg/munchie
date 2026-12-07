-- Authors can edit their post's caption and delete their own posts (#34).
-- Deleting a post cascades to its photos rows, likes and comments. Its photo files then belong to no post, so the
-- existing members_remove_unused_photos rule lets the author remove them from storage.
-- Dish ratings live in public.ratings, separate from posts, so a member's rating of a dish stays when a post is deleted.
grant update (caption) on public.posts to authenticated;
grant delete on public.posts to authenticated;

create policy authors_edit_posts on public.posts for update to authenticated
using ((select private.is_member()) and author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));

create policy authors_delete_posts on public.posts for delete to authenticated
using ((select private.is_member()) and author_id = (select auth.uid()));
