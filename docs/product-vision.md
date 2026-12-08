# Product vision

## Goal

Munchie is a social dining app for Vanderbilt students. It shows what each dining
hall is serving, lets students share real-time photos of their meals, and collects
ratings for individual dishes so everyone can make better decisions about where
and what to eat.

## Users

Vanderbilt students who sign in with a verified `@vanderbilt.edu` email address.
Content is visible only to signed-in campus members.

## Features

Status reflects the `main` branch. Update this table as features land.

### Accounts

| Feature | Description | Status |
| --- | --- | --- |
| Campus sign-in | Email verification code restricted to Vanderbilt addresses | Built |
| Profiles | Display name chosen on first sign-in; session persists across launches | Built |
| Student profiles | Open a student's profile from their post to see their posts and post, follower, and following counts | Built |
| Profile editing | Change display name and other profile details after setup | Built: Edit name on the Account screen; your posts and the header show the new name right away |

### Feed and posts

| Feature | Description | Status |
| --- | --- | --- |
| Photo posts | Camera or library photo, dining hall, and optional caption | Built |
| Shared feed | Paginated feed of all members' posts, pull-to-refresh, and post detail pages | Built |
| Automatic refresh | Feed reloads on its own when the app returns to the foreground | Built: the feed on screen reloads when you come back to the app, if it was last loaded 30 seconds or more ago; pull to refresh and the Refresh button still work |
| Edit and delete posts | Authors can correct or remove their own posts | Built: on a post's own page the author can edit the caption or delete the post (with a confirm step); its photos, likes and comments go with it |
| Likes and comments | React to and discuss other members' posts | Built: heart button and like count on every post; post detail lists comments oldest first, with a box to add one and Delete on your own |

### Dining halls

| Feature | Description | Status |
| --- | --- | --- |
| Hall pages | Each dining hall lists only the posts made there | Built |
| Open/closed status | Each hall shows whether it is currently open, based on its operating hours | Done: Dining tab shows open/closed from scraped hours |
| Live menus | Menus synced on a schedule from NetNutrition and attached to the correct hall | Built: weekly GitHub Actions sync imports menu items, browsable by station on each hall page (hall hours come from a migration; menu dates and meals are not stored); each hall on the Dining tab shows when its menu was last updated, and "Menu may be out of date" after 8 days; if the Dining tab can't load, it shows the last copy saved on the device and when it was saved |
| Meal posting windows | Posting limited to the meal periods a hall is serving | Built: the post form only offers halls that are serving (or closed under 30 minutes ago); closed halls show when they open; the database rejects posts to closed halls in production |

### Ratings

| Feature | Description | Status |
| --- | --- | --- |
| Dish ratings | Select a menu item and rate it; invalid scores are rejected by the database | Done: in the post form, pick a dish from the chosen hall and rate it 1–5 stars; the post shows the dish and stars in the feed; rating the same dish again changes your score |
| Aggregate ratings | Average ratings shown for dishes and dining halls | Built: each hall on the Dining tab and each dish in a hall's menu shows "4.2 ★ (12)" or "No ratings yet" |

### Social

| Feature | Description | Status |
| --- | --- | --- |
| Friends | Follow other students, see their posts, and browse follower/following lists | Built |

### Trust and safety

| Feature | Description | Status |
| --- | --- | --- |
| Member-only access | Database and storage policies enforce membership and ownership | Built |
| Moderation | Report and remove inappropriate content | Built: members report posts and comments with a reason (once each); moderators (the team) review them under Account → Review reports and remove or keep them |
| Upload cleanup | Scheduled removal of photos never attached to a post | Built: a daily GitHub Actions job deletes uploads that no post uses once they are 24 hours old |
| Threat model | Data-flow diagram, STRIDE threats, and OWASP review in [`docs/security/threat-model.md`](security/threat-model.md) | Built |

## Quality bar

- Every pull request runs lint, typecheck, unit tests, and integration tests
  against a real Supabase database in CI, with at least 70% code coverage.
- `main` is protected: changes merge through reviewed pull requests with passing checks.
- Every merge to `main` publishes a build artifact.
- Database permissions, not app navigation, enforce who can read and write data.

## Non-goals

- Email verification proves access to a Vanderbilt mailbox, not enrollment status.
- Munchie displays NetNutrition menus but is not a source of official nutrition
  or allergen information.
