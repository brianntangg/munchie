# Smoke tests

Playwright tests that run against a **deployed** Munchie: staging after every merge to `main`, and the read-only
subset on production after a release. They check the build is alive end to end, not every feature (that is what the
unit and integration tests in `apps/mobile` do).

| Test | Covers | Writes data |
| --- | --- | --- |
| `health.spec.ts` | `/health` returns 200, database reachable, and the expected commit and version | No |
| `sign-in.spec.ts` | The sign-in screen loads and rejects a non-Vanderbilt email; a signed-in member reaches the feed | No |
| `post-meal.spec.ts` | The main journey: post a meal photo at Rand, see it in the feed, and find the stored row; the post and photo are then deleted | Yes (`@writes`, staging only) |
| `pages.spec.ts` | Dining, Friends and Account render for a signed-in member with no page errors | No |

The smoke account signs in with a password through the Auth API (the app itself uses email codes, which a test
cannot receive). On staging, `seed-smoke-account.mjs` creates or resets it on every deploy.

## Run them

Against the local stack (`docker compose up` from the repository root):

```sh
cd e2e && npm ci && npx playwright install chromium
set -a; . ../.env; set +a
SUPABASE_URL=http://localhost:54321 SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY \
  SMOKE_EMAIL=smoke.test@vanderbilt.edu SMOKE_PASSWORD=local-smoke-password npm run seed:account
BASE_URL=http://localhost:8080 SUPABASE_URL=http://localhost:54321 SUPABASE_PUBLISHABLE_KEY=$ANON_KEY \
  SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY SMOKE_EMAIL=smoke.test@vanderbilt.edu \
  SMOKE_PASSWORD=local-smoke-password npm run smoke
```

| Variable | Meaning |
| --- | --- |
| `BASE_URL` | The deployed app |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | That environment's Supabase project (public values) |
| `SMOKE_EMAIL`, `SMOKE_PASSWORD` | The smoke account (GitHub `staging` environment secrets) |
| `SUPABASE_SERVICE_ROLE_KEY` | Staging only: cleans up the smoke test's post |
| `EXPECTED_COMMIT`, `EXPECTED_VERSION` | Optional: `/health` must report these |

`npm run smoke:read-only` skips the `@writes` test.
