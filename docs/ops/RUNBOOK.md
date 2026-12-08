# Munchie runbook

What to do to deploy, promote, roll back and debug Munchie. Background: [deployment](deployment.md),
[pipeline](../pipeline.md), [hosting ADR](adr-002-hosting-and-release.md).

## System overview

| | Staging | Production |
| --- | --- | --- |
| App | <https://munchie-staging.onrender.com> | <https://munchie.onrender.com> |
| Health | `/health` on each | `/health` on each |
| Host | Render web service `munchie-staging` | Render web service `munchie` |
| Database, auth, photos | Supabase project `munchie-staging` | Supabase project `munchie` (ref `zqugxvrfjosdjuvihwtt`) |
| Image | `ghcr.io/brianntangg/munchie:sha-<commit>` | the same image, also tagged `:<version>` |
| Deploys | Every merge to `main` (**Mobile CI**) | A `v*` tag plus approval (**Release**) |

**Access (names, not passwords):** GitHub repository admin: Brian Tang. Maintainers and production approvers: Brian
Tang, David Lee, Justin Kong, Tevin Park. Render workspace and both Supabase projects: Brian Tang (owner), with the
team invited as members. Secrets live only in Render, Supabase and GitHub environment secrets.

## Configuration and secrets

GitHub → **Settings → Environments**:

| Environment | Secrets | Variables |
| --- | --- | --- |
| `staging` (branch `main` only) | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`, `RENDER_DEPLOY_HOOK`, `SMOKE_EMAIL`, `SMOKE_PASSWORD` | `APP_URL`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` |
| `production` (tags `v*` only, required reviewer) | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`, `RENDER_DEPLOY_HOOK` | `SUPABASE_PROJECT_REF` |

Repository variables (public values): `PRODUCTION_URL`, `PRODUCTION_SUPABASE_URL`,
`PRODUCTION_SUPABASE_PUBLISHABLE_KEY`. Repository secrets: `ALERT_WEBHOOK_URL` (optional chat webhook),
`PRODUCTION_MONITOR_EMAIL` and `PRODUCTION_MONITOR_PASSWORD` (optional read-only monitor account).

Render → each service → **Environment**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_ENV`
(`staging`/`production`), `LOG_LEVEL=info`. Health check path: `/health`. Auto-deploy: **off**.

## Deploy to staging

- **Trigger:** merging a pull request to `main`. Nothing else deploys staging.
- **Watch:** Actions → **Mobile CI** → the run for the merge commit. Jobs: **Build container image** →
  **Deploy to staging** → **Smoke tests (staging)**.
- **Takes:** about 10–15 minutes from merge (checks ~6, image ~3, deploy and cold start 2–5, smoke tests ~2).
- **Done when:** **Smoke tests (staging)** is green and `https://munchie-staging.onrender.com/health` shows the
  merge commit.
- **If smoke tests fail:** open the run's `smoke-report-staging-<commit>` artifact (Playwright report with
  screenshots and traces). Fix in a new pull request; that commit cannot be released.

## Promote to production

1. Make sure the commit you want is green on staging (previous section) and that `VERSION` and `CHANGELOG.md` in
   that commit name the release (see [releases](../pipeline.md#releases)).
2. Tag and push from an up-to-date `main`:

   ```sh
   git switch main && git pull
   git tag -a v1.0.0 -m "Munchie 1.0.0" && git push origin v1.0.0
   ```

3. Actions → **Release** → the run for the tag. **Check staging passed** must be green.
4. **Approve:** the **Deploy to production** job waits with "Review deployments". A teammate other than the person
   who tagged (any of the four maintainers) clicks **Review deployments → production → Approve and deploy**.
5. The job migrates the production database, deploys the image, and waits for `/health` to show the new version.
6. **Verify production** runs read-only smoke tests. **Publish GitHub Release** creates the release.
7. **Check afterwards:** open <https://munchie.onrender.com/health> (version and commit), sign in with a Vanderbilt
   email, open the feed and a dining hall. Note the previous version shown in the job summary; it is what you roll
   back to.
8. **Export the production database** (the free plan has no downloadable backups). Supabase → production project →
   **Connect → Session pooler** → copy the URI, then:

   ```sh
   npx supabase db dump --db-url "<session pooler URI with the password>" -f munchie-prod-1.0.0.sql
   npx supabase db dump --db-url "<same URI>" --data-only -f munchie-prod-1.0.0-data.sql
   ```

   Keep both files in the team's private drive, **never in the repository** (they hold students' emails and posts).

A release candidate (`v1.0.0-rc1`) follows the same steps but stops after **Check staging passed** and publishes a
pre-release; production is not touched.

## Roll back

Use when production is broken by the latest release (alert, failed **Verify production**, or a user report).

1. **Decide:** check <https://munchie.onrender.com/health> for the running version. Find the previous good version in
   [Releases](https://github.com/brianntangg/munchie/releases) (or in the summary of the release run that replaced it).
2. **Roll back:** Actions → **Roll back production** → **Run workflow**, version = the previous good version (for
   example `1.0.0`), reason = one line. A reviewer approves, as for a release.
3. The workflow deploys `ghcr.io/brianntangg/munchie:<version>` by digest, waits until `/health` reports that
   version, records the time taken, and comments on the open incident issue.
4. **Check:** `/health` shows the old version; repeat the checks in step 7 of the promotion.
5. **Close** the incident issue with the cause, then fix forward: a pull request with the fix, a new patch version
   (`1.0.2`), and a normal release. Never re-tag a version.

**If GitHub Actions is down:** Render dashboard → `munchie` → **Events** → the last good deploy → **Rollback**
(redeploys that image). Record it on the incident issue.

### If a migration fails or has already run

- **A migration fails during a deploy:** `supabase db push` runs each migration in a transaction, so a failed one
  leaves the database unchanged and the deploy step never runs: the old version keeps serving. Fix the migration in
  a new pull request (never edit a merged migration) and release again.
- **The bad release included a migration that ran:** rolling back the image is still safe, because our migrations
  are additive (new tables, columns and functions; old code ignores them). Do **not** hand-edit the production
  database. If data must be corrected or an object removed, write a new forward migration, test it on staging
  (merge → staging deploy → smoke tests), then release it as a patch version.
- **Data loss or corruption:** Supabase dashboard → production project → **Database → Backups** (daily on paid plans;
  on the free plan use the latest `pg_dump` export). Restoring is a team decision, written up on the incident issue.

## Scheduled jobs

Both run against production from the `scheduled-jobs` environment (branch `main` only, no reviewer, since a schedule
cannot wait for one). It holds `SUPABASE_URL` (variable) and the production `SUPABASE_SERVICE_ROLE_KEY` (secret).

| Workflow | When | What it does |
| --- | --- | --- |
| Sync dining menus (`sync-menus.yml`) | Sundays 06:00 UTC | Scrapes NetNutrition and imports the menus |
| Clean up unused uploads (`cleanup-uploads.yml`) | Daily 08:30 UTC | Deletes photos with no post older than 24 hours; the run summary says how many |

To run either now: Actions → the workflow → **Run workflow**. The cleanup takes a minimum age in hours.

## Moderation

Members report a post or comment from the post's page. Moderators see the queue under **Account → Review reports**:
**Remove** takes the post or comment down for everyone (a post's photo files go in the next daily upload cleanup),
**Keep** closes the report. Reported content stays up until a moderator decides.

Moderators are the team. Add one in the Supabase SQL editor (production project), after they have signed in once:

```sql
insert into private.moderators (user_id) select id from auth.users where email = 'name@vanderbilt.edu';
```

Remove one with `delete from private.moderators where user_id = (select id from auth.users where email = '...');`.

## Grader accounts

Graders may not have a Vanderbilt inbox, so production has two test accounts that sign in with a password (the
**Grader? Sign in with a password** link on the sign-in screen). Students never get a password; only accounts made here
have one. The logins go only in the team's course submission (the Sprint 5 report), never in the repository,
README, CHANGELOG or release notes: the repository is public, and the admin account can remove anyone's posts.

1. Supabase (production project) → **Authentication → Users → Add user → Create new user**. Use a team member's
   plus address so any email reaches the team, for example `name+grader@vanderbilt.edu` (user) and
   `name+grader-admin@vanderbilt.edu` (admin); the database only admits `@vanderbilt.edu` addresses. Give each a long
   random password and tick **Auto Confirm User**.
2. Give both a display name, so graders go straight to the feed, and make the admin a moderator. In the SQL editor:

   ```sql
   insert into public.profiles (id, display_name)
   select id, case when email like '%+grader-admin@%' then 'Grader (admin)' else 'Grader' end
   from auth.users where email like '%+grader%@vanderbilt.edu'
   on conflict (id) do nothing;
   insert into private.moderators (user_id)
   select id from auth.users where email like '%+grader-admin@vanderbilt.edu'
   on conflict (user_id) do nothing;
   ```

3. Sign in with each one on production to check it works.

After grading, delete both under **Authentication → Users**. Their profiles, posts and moderator rows go with them.

## Posting windows

Production only takes posts for a hall while it is serving, plus 30 minutes after it closes. Staging and local
development turn the rule off so the tests can post at any hour.

**During grading the rule is off on production**, so graders can post whenever they try the app (the README tells them
so). Turn it off right after the 1.0.0 release, and back on once grading is over. In the Supabase SQL editor
(production project):

```sql
update public.app_settings set enforce_posting_windows = false;
```

To turn it back on, run the same line with `true`. Nothing needs redeploying: the database applies it to the next
post, and the Post screen picks it up the next time it opens. The grace period is `posting_grace_minutes` in the same
row (0–240).

## Where to look

| What | Where |
| --- | --- |
| Request logs (JSON) | Render → service → **Logs**. Search `"level":"error"`, a `request_id` (also in the `X-Request-Id` response header), or a path |
| Health | `/health` on each URL: version, commit, environment, database reachable, uptime |
| Uptime alerts | GitHub issues labeled [`incident`](https://github.com/brianntangg/munchie/issues?q=label%3Aincident), plus the team chat if `ALERT_WEBHOOK_URL` is set; runs under Actions → **Uptime monitor** |
| Deploy history | Render → service → **Events**; GitHub → **Deployments** (staging, production) |
| Database, auth, storage logs | Supabase dashboard → project → **Logs** |
| Pipeline runs | GitHub → **Actions** |

## Known failure modes

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| First request takes 30–60 s, or a smoke test times out once | Render free instance was asleep (cold start) | Wait and retry; the smoke tests retry once. Open `/health` before a demo |
| `/health` 503, `database_error: HTTP 5xx` or `timeout` | Supabase project paused (free tier pauses after 7 idle days) or down | Supabase dashboard → project → **Restore**; check status.supabase.com |
| `/health` 503, `database_error: HTTP 404` | The `health()` migration has not run on that project | Run the deploy again (it migrates first), or check the migration step log |
| Deploy step: "deploy hook returned HTTP 4xx" | Deploy hook rotated or wrong | Render → service → **Settings → Deploy Hook**, copy it into the environment's `RENDER_DEPLOY_HOOK` secret |
| Render cannot pull the image | GHCR package is private | GitHub → Packages → `munchie` → **Package settings → Change visibility → Public** |
| Migration step: authentication failed | Database password or access token changed or expired | Reset in Supabase, update `SUPABASE_DB_PASSWORD` / `SUPABASE_ACCESS_TOKEN` in that environment |
| Smoke tests: "the smoke account can sign in" fails | Staging service key or smoke secrets changed | Update `SUPABASE_SERVICE_ROLE_KEY`, `SMOKE_EMAIL`, `SMOKE_PASSWORD` in `staging`; the deploy re-seeds the account |
| Sign-in codes not arriving on production | SMTP credentials expired or sending limit reached | [Email delivery](../email-delivery.md); Supabase → **Auth → Logs** |
| Release: "No green 'Smoke tests (staging)' job" | The tagged commit never passed on staging | Fix forward, merge, wait for green, tag the new commit with a new version |
| Over the free-tier hours | Both Render services kept awake | Let staging sleep; production uses ~720 of 750 hours |

## Rollback drill log

| Date | Bad version | What broke | Detected by | Detected at | Recovered at | Time to recover |
| --- | --- | --- | --- | --- | --- | --- |
| _fill in_ | | | | | | |
