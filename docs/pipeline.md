# CI/CD pipeline

Three workflows take a change from pull request to production:

| Workflow | File | Runs on | What it does |
| --- | --- | --- | --- |
| Mobile CI | [`ci.yml`](../.github/workflows/ci.yml) | Every pull request and every merge to `main` | All checks and the container image build. On `main` it also pushes the image, deploys it to **staging** and runs the smoke tests there |
| Release | [`release.yml`](../.github/workflows/release.yml) | A `v*` tag (or a manual run naming a tag) | Checks that the tagged commit passed on staging, then, after a reviewer approves, promotes **the same image** to **production** and publishes the GitHub Release |
| Roll back production | [`rollback.yml`](../.github/workflows/rollback.yml) | Manual | Puts a previous release's image back on production ([runbook](ops/RUNBOOK.md#roll-back)) |
| Uptime monitor | [`uptime.yml`](../.github/workflows/uptime.yml) | Every 10 minutes | Checks production `/health` and raises an alert when it fails |

Where everything runs is in [deployment](ops/deployment.md); why, in the
[hosting ADR](ops/adr-002-hosting-and-release.md); how to operate it, in the [runbook](ops/RUNBOOK.md).

## From pull request to production

```mermaid
flowchart LR
  pr([Pull request]) --> checks
  subgraph checks [Checks: every pull request and merge]
    direction TB
    unit[Lint, typecheck,<br/>unit tests 70% gate] --> integ[Integration tests<br/>local Supabase] --> cov[Coverage report]
    scraper[Scraper lint + tests]
    server[Web server tests]
    sec[Security scan<br/>pins, npm/pip audit,<br/>Semgrep, Bandit, gitleaks]
  end
  checks --> image[Build container image<br/>PR: build + check<br/>main: push to GHCR<br/>tag sha-commit]
  image -- merge to main --> stg[Deploy to staging<br/>migrate staging DB + seed<br/>deploy image by digest<br/>wait for /health]
  stg --> smoke[Smoke tests on staging<br/>health, sign-in,<br/>post a meal, screens]
  smoke -. green run required .-> tag([git tag v1.2.3<br/>on main])
  tag --> check[Release: check staging passed<br/>tag image with version]
  check --> approve{{Approval<br/>production environment<br/>required reviewer}}
  approve --> prod[Deploy to production<br/>migrate production DB<br/>same image digest<br/>wait for /health]
  prod --> verify[Verify production<br/>read-only smoke tests]
  verify --> rel[GitHub Release<br/>notes from CHANGELOG]
  verify -. fails .-> alert[Incident issue + chat alert<br/>then roll back]
```

## Stages

| Stage (job) | What it does | Fails when |
| --- | --- | --- |
| Lint and typecheck mobile app | `npm ci` from the lock file, ESLint, `tsc --noEmit`, Jest unit tests with coverage | Lint or type errors, a failing unit test, or coverage of `src/lib` below 70% |
| Integration tests (local Supabase) | Starts Supabase in the runner, runs the pgTAP database tests, then the backend tests through supabase-js | A database rule or an app-to-backend check fails |
| Coverage report | Posts the coverage table to the run summary | Integration tests failed, so it is skipped |
| Scraper lint and tests | ruff and pytest on saved pages | Lint errors or a failing parser test |
| Web server tests | `node --test` on `server/lib.mjs` (health body, logging, path handling, config injection) | A failing test or line coverage below 90% |
| Security scan | Action pins, `npm audit`, `pip-audit`, Semgrep, Bandit, gitleaks over the whole history | See [scan results](security/scan-results.md) |
| Build container image | Builds the multi-stage `Dockerfile`. On a pull request it loads the image and checks it runs as non-root, has no npm or source maps, serves `/health` and logs JSON. On `main` it pushes `ghcr.io/brianntangg/munchie:sha-<commit>` | The Dockerfile is broken or a check fails |
| Deploy to staging (main only) | `supabase db push --include-seed` to the staging project, seeds the smoke-test account, calls the Render deploy hook with the image **digest**, then waits until staging `/health` reports this commit | A setting is missing, a migration fails, or staging never reports the commit (15 minutes) |
| Smoke tests (staging) (main only) | Playwright against the staging URL ([e2e](../e2e/README.md)) | Any smoke test fails. The run is red and `release.yml` refuses to promote this commit |

A green run on `main` ends with the new commit live on staging and smoke tested.

## Releases

Versions follow semantic versioning. [`VERSION`](../VERSION) holds the version the next release will have,
and `/health` reports it. [`CHANGELOG.md`](../CHANGELOG.md) lists user-visible changes per version.

1. In a pull request, set `VERSION` (for example `1.0.0`) and move the `Unreleased` entries in `CHANGELOG.md`
   under `## [1.0.0] - date`. Merge it and wait for the staging smoke tests to pass.
2. Tag that commit on `main` and push the tag: `git tag v1.0.0 <commit> && git push origin v1.0.0`.
3. **Release** runs:
   - **Check staging passed**: the tag must match `VERSION`, be on `main`, and its commit must have a green
     **Smoke tests (staging)** job. The image built for that commit gets the version tag (`:1.0.0`); nothing is rebuilt.
   - **Deploy to production**: waits for a reviewer to approve in the Actions run, migrates the production
     database (never seeded), deploys the image by digest, and waits for `/health` to report the version and commit.
   - **Verify production**: read-only Playwright checks. A failure opens an `incident` issue and alerts the team.
   - **Publish GitHub Release**: notes are the version's `CHANGELOG.md` section plus the image digest.

A tag with a suffix (`v1.0.0-rc1`) is a release candidate: it is checked against staging and published as a
pre-release, but never deployed to production.

## Protecting `main`, tags and production

- **Branch protection on `main`:** a pull request with one teammate's approval (stale approvals dismissed), every
  check green on an up-to-date branch (including **Security scan**, **Web server tests** and
  **Build container image**), resolved conversations, no force pushes, same rules for admins.
- **Tags:** a ruleset ("Release tags") stops anyone but repository admins from moving or deleting a `v*` tag once
  it exists, and `release.yml` refuses a tag whose commit is not on `main`.
- **Environments** (**Settings → Environments**):
  - `staging` accepts deployments only from `main`.
  - `production` accepts deployments only from `v*` tags (releases) and `main` (the rollback and menu-sync
    workflows), and requires a reviewer from the team.
  - Each has its own secrets ([runbook](ops/RUNBOOK.md#configuration-and-secrets)); pull request runs can read neither.

## Walkthrough: red, green, deploy

1. **Red.** Push a commit with a lint error; the pull request's **Checks** tab shows the failing job and line.
2. **Green.** Fix it and push. Every check re-runs and passes, including the image build.
3. **Merge.** On `main` the run continues: **Build container image** pushes `sha-<commit>`, **Deploy to staging**
   links to the staging URL, and **Smoke tests (staging)** uploads its Playwright report as an artifact.
4. **Release.** Tag the commit; approve **Deploy to production** when asked; the run links to production and to the
   new GitHub Release.

Shown failing on purpose: a smoke test failing on staging blocks the release (**Check staging passed** stops with
"No green 'Smoke tests (staging)' job"). See the [runbook](ops/RUNBOOK.md) for recovery steps.
