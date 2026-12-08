# Changelog

User-visible changes to Munchie, by version. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/). The release workflow publishes each version's section
as its GitHub Release notes.

## [Unreleased]

## [1.0.3] - 2026-12-08

Ends the Sprint 5 rollback drills: production gets 1.0.2's fixes without its deliberate defect.

### Added

- **Password sign-in for grader test accounts** (from 1.0.2, which was rolled back): graders without a Vanderbilt inbox sign in with the test accounts given in our course submission. Students still sign in with an emailed code.

### Fixed

- **Sign-in:** a non-Vanderbilt email shows "Use your @vanderbilt.edu email address." again on production (removes the 1.0.2 drill defect).
- **Dining halls:** the Dining tab loads on production (the 1.0.1 drill fix, also from 1.0.2).

## [1.0.2] - 2026-12-08

Second rollback drill release (Sprint 5). 1.0.1's defect hid behind sign-in, where the production checks don't look,
so this one is deliberately placed where they do. Production is rolled back to 1.0.0 when the checks catch it.

### Added

- **Password sign-in for grader test accounts:** a **Grader? Sign in with a password** link on the sign-in screen, so graders without a Vanderbilt inbox can use the test accounts given in our course submission. Students still sign in with an emailed code.

### Fixed

- **Dining halls:** the Dining tab loads on production again (removes the 1.0.1 drill defect).

### Known issues

- **Sign-in:** on production, entering a non-Vanderbilt email shows "Invalid email." instead of "Use your @vanderbilt.edu email address." This defect is deliberate and only happens on production; Vanderbilt addresses sign in normally.

## [1.0.1] - 2026-12-08

Rollback drill release (Sprint 5): a deliberately bad version, rolled back to 1.0.0 on production.

### Known issues

- **Dining halls:** on production, the Dining tab fails to load. This defect is deliberate and only happens on production, so staging passes; the post-deploy production smoke tests are expected to catch it, and production is rolled back to 1.0.0.

## [1.0.0] - 2026-12-08

First production release, promoted from staging after the release candidate.

### Added

- **Dining hall menus:** each hall's page lists its dishes grouped by station, with stations you can expand and collapse.
- **Automatic feed refresh:** the feed on screen reloads by itself when you come back to the app or the browser tab, if it last loaded 30 seconds or more ago.
- **Average ratings:** each hall on the Dining tab and each dish in a hall's menu shows its average, such as "4.2 ★ (12)", or "No ratings yet" (#30).
- **Edit your display name** from the Account screen; your posts and the header show the new name straight away (#33).
- **Edit or delete your own posts:** change a post's caption, or delete the post along with its photos, likes and comments, from the post's page (#34).
- **Meal posting windows:** you can post to a hall while it is serving, or up to 30 minutes after it closes; closed halls show when they open (#32).
- **Reporting and moderation:** report a post or comment with a reason; moderators review reports under Account and remove or keep the content (#37).
- **Upload cleanup:** a daily job removes photos that never became part of a post (#38).
- **Friends empty state:** members who follow no one see how to find people to follow, with a button to the feed; Friends offers Retry when it fails to load (#36).
- **Menu freshness:** each hall on the Dining tab shows when its menu was last updated, with a warning once it is more than 8 days old; if the halls can't load, the last copy saved on your device is shown with when it was saved (#93).
- Production now runs at <https://munchie.onrender.com>, with a separate staging environment.

### Fixed

- A new member's initials appear in the header right after they choose a name, instead of only after a reload.

### Known issues

- Free hosting sleeps when idle, so the first visit after a quiet period can take up to a minute.
- Posting is limited to meal times in production only, and switched off there while the course is grading; staging allows posting at any hour so the automated tests can run.
- Sign-in requires a `@vanderbilt.edu` address; graders sign in with their own Vanderbilt email (see the README).
- One accepted dependency advisory remains until the Expo SDK 58 upgrade (DEBT-01 in `docs/security/debt-register.md`).

## [1.0.0-rc1] - 2026-12-07

Release candidate at feature freeze, deployed to staging.

### Added

- **Sign-in** with a Vanderbilt email and a 6-digit code; first sign-in creates the account and asks for a display name. Sessions persist between launches.
- **Meal posts:** up to five photos per post from the camera or library, a dining hall, an optional caption, and a dish label for each photo, chosen from the hall's menu or typed.
- **Dish ratings:** rate each dish 1–5 stars while posting; the post keeps the score it was posted with, and rating the same dish again updates your score.
- **Feed:** paginated feed of everyone's meals with pull to refresh and a post page.
- **Dining halls:** each hall's open/closed status from its hours, its menu synced weekly from NetNutrition, and the posts made there.
- **Profiles:** open a student's profile from their post to see their posts and their post, follower and following counts.
- **Friends:** follow and unfollow students, a Friends feed of the people you follow, and follower and following lists.
- **Likes and comments:** like a meal, see the like count, read comments oldest first, add a comment (up to 280 characters) and delete your own.
- **Header** with Friends and your account in the corners, and redesigned sign-in, code and name screens.
- **Operations:** the app now runs as a container with a `/health` endpoint (version, commit, database status) and structured JSON request logs, on separate staging and production environments.

### Security

- Member-only access enforced by database and storage rules; only `@vanderbilt.edu` accounts are members.
- Every pull request runs dependency audits, static analysis and a secret scan; dependencies with critical and high advisories were updated.

[Unreleased]: https://github.com/brianntangg/munchie/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/brianntangg/munchie/compare/v1.0.0-rc1...v1.0.0
[1.0.0-rc1]: https://github.com/brianntangg/munchie/releases/tag/v1.0.0-rc1
