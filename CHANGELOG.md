# Changelog

User-visible changes to Munchie, by version. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/). The release workflow publishes each version's section
as its GitHub Release notes.

## [Unreleased]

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

[Unreleased]: https://github.com/brianntangg/munchie/compare/v1.0.0-rc1...HEAD
[1.0.0-rc1]: https://github.com/brianntangg/munchie/releases/tag/v1.0.0-rc1
