# Codebase and backend

## App structure

`apps/mobile/package.json` starts Expo Router through `expo-router/entry`.
There is no `App.tsx` or custom `index.ts` entry point. The `@/` import alias maps
to `src/` in `tsconfig.json`; restart Metro after changing aliases or entry points.

| File or directory under `apps/mobile/src/` | Responsibility |
| --- | --- |
| `app/_layout.tsx` | Auth provider and session-protected navigation |
| `app/(auth)/sign-in.tsx` | Email-code sign-in and missing-configuration screen |
| `app/(tabs)/_layout.tsx` | Feed, Dining, Post, Friends, Account; profile setup gate |
| `app/(tabs)/new-post.tsx` | Choose a hall, then camera/library selection of up to 5 photos, JPEG preparation, publishing. After photos are added it opens a full-screen "What did you eat?" step (see `PhotoDetails`); the form itself shows a summary of every photo |
| `app/dining/[id].tsx` | Feed filtered by dining hall |
| `app/post/[id].tsx` | Single post from Supabase |
| `app/profile/[id].tsx` | A student's name, post count, and posts; opened from a post's author |
| `app/profile/[id]/connections.tsx` | A student's followers and following lists |
| `components/ui.tsx`, `theme.ts` | Shared visual components and design tokens |
| `components/form-ui.tsx` | Form helpers and styles used by login, profile, post, and feed; wraps the shared Button |
| `components/Feed.tsx`, `PostCard.tsx` | Paginated feed and actual uploaded photos |
| `components/FollowButton.tsx`, `ProfileStats.tsx` | Follow controls and clickable follower/following counts |
| `components/Feed.tsx`, `PostCard.tsx` | Paginated feed; a post's photos swipe side by side, showing the dish (and its score) in the photo on screen |
| `components/PhotoDetails.tsx` | The "What did you eat?" step: a large preview, a strip of all the photos, a field that searches the hall's menu as you type (3 best matches; pick one to rate it, or keep what you typed), 3 dishes offered before anything is typed (the hall's most-rated, or the first on its menu when none are rated yet), and the photo summary list on the form |
| `components/StarRating.tsx` | Tap-to-choose 1–5 star input |
| `components/ProfileGate.tsx` | Loads profile or asks a signed-in user to create one |
| `lib/auth.tsx` | Session restoration, auth events, foreground token refresh |
| `lib/supabase.ts` | Client configuration and persistent session storage |
| `lib/password-sign-in.ts` | Password sign-in for the grader test accounts (same `@vanderbilt.edu` rule as the code sign-in; a clear message for a wrong password) |
| `lib/posts.ts` | Joined post queries (each photo with its dish and its author's score for it), signed photo URLs, upload/insert workflow for the cover and extra photos |
| `lib/post-with-rating.ts` | The post form's logic: publish the post then save each rating the member chose (a failed rating never reposts), when the form can be submitted, and the button label |
| `lib/dining.ts` | Dining halls in name order, saved on the device after each load so a failed load can show the last copy (with when it was saved); "Menu updated" labels from `dining_halls.menus_updated_at`, out of date after 8 days |
| `lib/menu.ts` | A hall's dishes (ordered by station, then name), ranked 3-dish suggestions used by the post form, and the hall's most-rated dishes (ranked in the database by `popular_dishes`) |
| `lib/ratings.ts` | Score validation (whole numbers 1–5), submit or replace a dish rating, the current user's score, dish averages |
| `lib/profiles.ts` | A student's display name with post, follower, and following counts (count-only queries), and count labels |
| `lib/follows.ts` | Follow mutations, following IDs, and follower/following profile queries |
| `lib/feed-refresh.ts` | When returning to the app should reload the feed (30 seconds or more since it last loaded) |
| `lib/likes.ts` | Like and unlike a post (liking twice is harmless; unlike names your own row), and per-post like counts (count-only requests, so the 1,000-row API limit never cuts them short) plus whether the viewer liked each post |
| `lib/comments.ts` | Comment validation (1–280 characters after trimming, counted like the database), a post's comments oldest first with author names (paged past the 1,000-row API limit), add a comment, delete your own (already-deleted counts as success) |
| `lib/database.types.ts` | Generated database types; regenerate after schema changes |

## Authentication and data flow

1. The app calls Supabase Auth `signInWithOtp` with a Vanderbilt email address.
2. The user enters the emailed code; `verifyOtp` creates the session.
3. `ProfileGate` checks `profiles` and asks for a display name if needed.
4. Client requests use the publishable key plus the signed-in user's token.
   Database row-level security and column grants enforce access on the server.
5. Session storage persists login; the auth provider manages token refresh as
   the app changes foreground/background state.

The migration's trigger rejects non-Vanderbilt addresses on account creation and
email changes. The membership helper checks the current `auth.users` record for
a confirmed campus email, rather than trusting editable user metadata. Navigation
protection is a UI convenience, not a substitute for database permissions.

## Database and storage

| Resource | Data and access |
| --- | --- |
| `profiles` | Auth user ID and display name (1–40 trimmed characters); members read, users create/update their own profile |
| `dining_halls` | Seeded ID/name reference list plus weekly `hours` (scraped from NetNutrition, loaded by migration); members read; app clients cannot write |
| `menu_items` | Dish name and optional station/category per dining hall, one row per dish per hall; members read; app clients cannot write (the menu importer loads them) |
| `posts` | Author, hall, cover photo path, optional dish of the cover photo (`menu_item_id`, which must be served at the post's hall) or free-text label (`dish_text`) with an optional 1–5 score (`dish_text_score`), caption (up to 280 characters), server timestamp; members read and create their own posts |
| `post_photos` | A post's photos in slots 0–4 (at most 5), each with an optional menu dish served at the post's hall (once per post) or optional free text of 1–100 characters, never both. A menu dish's score (`menu_item_score`) is copied by a trigger from the author's rating in `ratings` when that rating is saved, onto each of their photos of the dish that has no score yet, and then stays fixed, so re-rating a dish does not change older posts. Members cannot write it. Free text can carry its own 1–5 score (`dish_text_score`), saved with the photo and never counted in a dish's average. Slot 0 is the cover and is recorded by a trigger when the post is created; the author adds slots 1–4 afterward; members read; no updates or deletes |
| `ratings` | Author, menu item, score (whole number 1–5), server timestamps; one rating per member per dish; members read all ratings and create or change only their own score; no deletes |
| `follows` | Follower (from the session) and followee, server timestamp; one-way; no self-follows or duplicates; members read all follows and create or delete only their own |
| `likes` | Post and liker (from the session), server timestamp; one like per member per post; members read all likes and add or remove only their own |
| `comments` | Post, author (from the session), text (at most 280 characters, not blank or whitespace-only), server timestamp; members read all comments, add their own, and delete only their own; no edits |
| `food-photos` bucket | Private JPEGs up to 5 MB; members read; uploads must be in the current user's folder |

Posts require an existing uploaded photo at `user-id/post-id.jpg`. Clients cannot
set post timestamps or update/delete posts. Storage policies permit removing an
owner's unused uploads, but protect objects already referenced by a post or a post's extra photos.
Extra photos are stored at `user-id/photo-id.jpg` and must be uploaded before they are attached.

Dining halls are inserted by the migration so local and hosted databases agree.
`supabase/seed.sql` adds demo menu items for local development and tests; it does
not create users or posts, and hosted projects do not run it. Hall names and hours are reference data loaded by migrations, not a live feed; refresh hours with the scraper's `--hours-only` and `--export-sql` modes.

## Posting and reading

The post screen resizes large photos to a maximum dimension of 1440 pixels and
encodes JPEGs before upload. It generates a stable post ID for retries (the first
photo, the cover, is stored under it) and a stable ID per extra photo, uploads
every object, then inserts the post and attaches the extra photos in one request.
On an insert error, it checks whether the post committed before attempting cleanup.
Unknown commit status preserves the photos. If attaching extra photos fails after
the post was saved, a retry skips the post and finishes attaching them.
Drafts remain in component memory after a failed request; they do not survive an
app restart. Crashes or network loss can leave unused objects; scheduled cleanup
is not implemented.

Feeds read 20 posts per page, sorted by `created_at` and `id` descending. Queries
can filter by author or hall. Profile and hall names are joined from their tables.
Photos use signed URLs valid for one hour. Refreshing or revisiting a feed loads
fresh data and URLs. A manual Refresh feed button also supports browser demos.
There are no realtime subscriptions or server-enforced meal windows yet.

## Database changes

Run Supabase CLI commands from the repository root:

```sh
npx --yes supabase migration new describe_change
```

Write SQL in the new migration, then apply it to the running local database:

```sh
npx --yes supabase migration up --local
npx --yes supabase test db
npx --yes supabase gen types typescript --local > apps/mobile/src/lib/database.types.ts
```

Commit migrations and generated types together. Create new migrations for future
schema changes instead of rewriting migrations already applied by teammates.
Keep the existing access controls when adding features. Prefer reproducible
migrations over changes made only through Studio.

Merging a migration applies it to the hosted database before the new site deploys
(see the [pipeline](pipeline.md#continuous-delivery)), so for a short time the
previous site runs against the new schema. Keep migrations additive: add tables
and columns rather than renaming or dropping them in the same pull request that
changes the app. Drop what the app no longer uses in a later pull request.

See [Supabase's migration guide](https://supabase.com/docs/guides/local-development/database-migrations).

## Hosted development

The web app runs as a container on two environments, each with its own hosted Supabase project: staging,
deployed on every merge to `main`, and production (<https://munchie.onrender.com>), deployed by promoting a
release (see the [pipeline](pipeline.md), [deployment](ops/deployment.md) and [runbook](ops/RUNBOOK.md)).
The web server injects each environment's Supabase URL and publishable key at runtime; Expo builds read
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead.

The production database holds only real data. Keep it that way:

- CI applies migrations to staging on every merge to `main` and to production on each release, before the
  new image deploys. Do not push migrations by hand, and never run
  `supabase db push --include-seed` or `supabase db reset --linked`; `seed.sql`
  holds demo dishes for local development only.
- Do not change the hosted schema in the dashboard. Migrations are the only source
  of truth, and a change made there can make the next CI migration fail.
- Integration tests run only against local Supabase. `apps/mobile/scripts/helpers.ts`
  refuses non-localhost URLs, so they cannot create test accounts in the hosted project.
- Only the publishable key goes in GitHub variables or the app. The service-role
  key goes only in Actions secrets, for the menu sync job.

To set up a new hosted project (for example, a fresh copy for another team):

1. Create a development project in the [Supabase dashboard](https://supabase.com/dashboard).
2. From the repository root, run `npx --yes supabase login`, then
   `npx --yes supabase link --project-ref YOUR_PROJECT_REF` with the real reference.
3. Review the target project and pending migrations with
   `npx --yes supabase db push --dry-run`; apply with `npx --yes supabase db push`.
4. Enable email authentication and email confirmation in hosted Auth settings.
   Local `config.toml` Auth settings and templates are not automatically applied
   by a database migration.
5. Follow [real email delivery](email-delivery.md) to configure SMTP and code templates.
6. Set the app's URL and publishable key to that hosted project, restart Expo,
   and repeat the two-user acceptance flow with real campus mailboxes.

7. Create the GitHub environment and Render service for it, with the secrets and variables in the
   [runbook](ops/RUNBOOK.md#configuration-and-secrets).

Local accounts and photos do not automatically transfer to the hosted project.
Use the manual checklist for a hosted demo.
