# Munchie

[![Mobile CI](https://github.com/brianntangg/munchie/actions/workflows/ci.yml/badge.svg)](https://github.com/brianntangg/munchie/actions/workflows/ci.yml)
[![Release](https://github.com/brianntangg/munchie/actions/workflows/release.yml/badge.svg)](https://github.com/brianntangg/munchie/actions/workflows/release.yml)
[![Uptime](https://github.com/brianntangg/munchie/actions/workflows/uptime.yml/badge.svg)](https://github.com/brianntangg/munchie/actions/workflows/uptime.yml)

Munchie lets Vanderbilt students share campus dining photos, rate dishes, and see
what others are eating. It is an Expo/React Native app (web and phone) backed by
Supabase authentication, PostgreSQL and private photo storage.

| | URL |
| --- | --- |
| **Production** | <https://munchie.onrender.com> ([health](https://munchie.onrender.com/health)) |
| **Staging** | <https://munchie-staging.onrender.com> ([health](https://munchie-staging.onrender.com/health)) |
| Releases | <https://github.com/brianntangg/munchie/releases> · [CHANGELOG](CHANGELOG.md) |

Both run on free hosting that sleeps when idle: the first visit can take up to a minute.

## Test accounts for graders

Students sign in with a one-time code sent to their **`@vanderbilt.edu`** inbox. Graders don't need one: on
**production** (<https://munchie.onrender.com>), tap **Grader? Sign in with a password** under the sign-in button and
use one of the two test accounts below. **Their emails and passwords are in our Sprint 5 submission**, not here: this
repository is public, and anyone with the logins could sign in.

| Account | What it can do |
| --- | --- |
| User | Everything a student can: post, rate, follow, like, comment, report |
| Admin (moderator) | All of the above, plus **Account → Review reports** to remove or keep reported posts and comments |

These are test accounts made for grading; we delete them after grading. If you do have a Vanderbilt email, you can also
sign in with a code as a student would.

Two things to know when grading on production:

- **You can post at any hour.** Munchie normally takes posts for a hall only while it is serving (plus 30 minutes),
  but that limit is switched off for the grading period, so posting works even when every hall is closed. Closed
  halls still show when they open next ([runbook](docs/ops/RUNBOOK.md#posting-windows)).
- **The moderation queue needs a moderator account.** Any account can **Report** a post or comment. Only moderators
  see **Account → Review reports**: use the admin test account above ([runbook](docs/ops/RUNBOOK.md#moderation)).

Staging is for the pipeline: it holds seed data and a smoke-test account whose
password is a GitHub Actions secret, and it does not send email.

## Run it locally (one command)

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose).

```sh
git clone https://github.com/brianntangg/munchie.git && cd munchie
cp .env.example .env
docker compose up --build
```

Then open:

- **App:** <http://localhost:8080>. Sign in with any `name@vanderbilt.edu` address (nothing is sent to a real inbox).
- **Sign-in codes:** <http://localhost:54324> (the captured email shows the 6-digit code).
- **Health:** <http://localhost:8080/health>.

Compose starts the app image from the `Dockerfile` plus Postgres, Auth, the REST API,
Storage, an API gateway and a mail catcher, applies every migration in
`supabase/migrations`, and loads demo menu items. Stop with `Ctrl+C`; `docker compose down -v`
also deletes the local data. For live-reload development with Expo (browser, phone, simulators),
follow the [setup guide](docs/local-development.md).

## Run the tests

| What | Command | Where |
| --- | --- | --- |
| Lint, types, unit tests (70% coverage gate) | `npm ci && npm run lint && npm run typecheck && npm test -- --coverage` | `apps/mobile` |
| Database rules (pgTAP) and backend integration tests | `npx --yes supabase start`, `npx --yes supabase test db`, then `npm run test:backend` | repo root, then `apps/mobile` ([details](docs/integration-tests.md)) |
| Web server (health, logs) | `npm test` | `server` |
| Scraper | `pip install -r requirements.txt && ruff check . && pytest` | `scraper` |
| Smoke tests against a running app | `npm ci && npm run smoke` (with the variables in [e2e/README.md](e2e/README.md)) | `e2e` |

CI runs all of them on every pull request; see the [pipeline](docs/pipeline.md).

## User guide

| | |
| --- | --- |
| <img src="docs/images/sign-in.png" width="220" alt="Sign-in screen"> | **Sign in.** Enter your Vanderbilt email and tap **Send sign-in code**, then type the 6-digit code from your inbox. The first time, choose the name other students will see. |
| <img src="docs/images/feed.png" width="220" alt="Feed"> | **Feed.** Everyone's latest meals, newest first. Pull down or tap **Refresh feed** for new posts. Tap a photo for the post page, the heart to like it, **Comments** to read and add comments, and a name to open that student's profile. |
| <img src="docs/images/post-photo.png" width="220" alt="Labeling a photo with a dish"> | **Share a meal.** Tap **Post** (or **Share a meal**), choose the dining hall, then take or choose up to five photos. For each photo, search the hall's menu and pick the dish (or type your own), and optionally rate it 1–5 stars. You can post to a hall while it is serving, or up to 30 minutes after it closes; closed halls are greyed out with when they open. |
| <img src="docs/images/post.png" width="220" alt="Post form with caption"> | **Post it.** Add an optional caption and tap **Post meal**. Your ratings count toward each dish's average. |
| <img src="docs/images/dining.png" width="220" alt="Dining halls"> | **Dining halls.** See which halls are open now and until when, each hall's average rating ("4.2 ★ (12)", or "No ratings yet"), and when its menu was last updated ("Menu may be out of date" in red if it is more than 8 days old). If the halls can't load, the last copy saved on your device is shown with the time it was saved. |
| <img src="docs/images/hall.png" width="220" alt="A dining hall's menu"> | **A hall's menu.** Tap **View recent meals** on a hall for its menu, grouped by station: tap a station to show its dishes with their average ratings. The hall's posts are below. |
| <img src="docs/images/post-page.png" width="220" alt="Your own post"> | **A post's page.** Tap **Comments** on a post to like it, read and add comments, and **Report** a post or comment that doesn't belong (with a reason). On your own post you can **Edit caption** or **Delete post** (it asks first; the photos, likes and comments go too). |
| <img src="docs/images/account.png" width="220" alt="Account"> | **Friends and account.** The top-left icon opens Friends: the meals of people you follow. Your initials (top right) open your account: **Edit name**, your posts, follower and following lists, and **Sign out**. Moderators also see **Review reports**, where they remove reported posts and comments or keep them. |

## What's in the box

- Sign in with a Vanderbilt email code; display name; session kept between launches.
- Meal posts with up to five photos, a dining hall, a caption, and a dish label and 1–5 star rating per photo.
- Shared feed with paging and post pages; likes and comments.
- Dining halls with open/closed status from their hours, weekly menus synced from NetNutrition, and their posts.
- Student profiles with follow/unfollow, a Friends feed, and follower/following lists.
- Member-only access enforced by database and storage rules.

## Documentation

- [Deployment](docs/ops/deployment.md) (diagram, container, configuration) · [Runbook](docs/ops/RUNBOOK.md) ·
  [Hosting ADR](docs/ops/adr-002-hosting-and-release.md) · [CI/CD pipeline](docs/pipeline.md)
- [Product vision](docs/product-vision.md) · [Codebase and backend](docs/architecture.md) ·
  [Demo and testing](docs/testing.md) · [Integration tests](docs/integration-tests.md)
- [Security: threat model, scan results, debt register](docs/security/) · [Email delivery](docs/email-delivery.md) ·
  [Dining scraper](scraper/README.md)

## Repository map

| Path | Purpose |
| --- | --- |
| `apps/mobile/src/app/` | Expo Router screens and navigation |
| `apps/mobile/src/components/` | Shared UI, feed, sign-in, profile, comments |
| `apps/mobile/src/lib/` | Supabase client, queries and app logic (unit tested) |
| `server/` | Production web server: static app, `/health`, JSON logs |
| `e2e/` | Playwright smoke tests run against staging and production |
| `supabase/` | Migrations, database tests, seed data, email templates |
| `docker/`, `docker-compose.yml`, `Dockerfile` | Container image and the local stack |
| `scraper/` | Python NetNutrition menu scraper and importer |
| `.github/workflows/` | CI, release, rollback, uptime monitor, menu sync |
| `docs/` | Documentation (above) |

## Future work

- **Post authors moderating their own comments:** let authors remove comments on their posts (today only moderators can), if the team decides it doesn't get in the way of honest reviews.
- **Menus by date and meal:** the sync stores each hall's dishes, not which day or meal serves them.
- Expo SDK 58 upgrade to clear the last accepted npm advisory (DEBT-01) and CAPTCHA on sign-in (DEBT-02).
- Native app store builds; today the phone app runs through Expo, and the web app is the release.
- Paid tiers to remove cold starts and add daily database backups ([ADR-002](docs/ops/adr-002-hosting-and-release.md)).

## Contributing

`main` is protected; all changes go through a pull request.

1. Create a branch from `main` for one feature or fix.
2. Open a pull request and fill in the template.
3. Enable **Auto-merge (squash)** on your own pull request.
4. A pull request merges after one teammate approves and CI passes. Reviewers
   approve but do not merge someone else's pull request; auto-merge does it.
5. If `main` changes while your pull request is open, select **Update branch**.
6. Stacked pull requests: when your branch builds on another open pull request, set
   its base to that branch so the diff shows only your work, but **never merge a pull
   request whose base is not `main`**. Branch protection (required review and CI)
   only applies to `main`. Wait for the pull request below yours to merge; GitHub then
   switches yours to `main`, and it merges through the normal review.

Every pull request automatically requests review from the team
(see [CODEOWNERS](.github/CODEOWNERS)).

Developed for Vanderbilt University's Principles of Software Engineering course.
Team: Brian Tang, David Lee, Justin Kong, and Tevin Park.
