# ADR-002: Hosting and release path

- **Status:** Accepted, Sprint 5 (12/7/2026)
- **Deciders:** Munchie team
- **Related:** [deployment](deployment.md), [runbook](RUNBOOK.md), [ADR-001 CI supply chain](../security/adr-001-ci-supply-chain.md)

## Context

Through Sprint 4 the web app was a static export on GitHub Pages, deployed on every merge to `main`, talking to
one hosted Supabase project. Sprint 5 requires a container, a staging environment deployed on every merge, a
production environment that only receives builds already tested on staging, a health endpoint the host uses,
structured logs, and a rollback path. The team has no budget, so every piece must have a free or student tier.

Munchie's backend is Supabase (Postgres, Auth, Storage and row-level security). The only process we run ourselves
is the web front end, so "the application container" is the web app plus a small server for `/health` and logs.

## Options considered

| Option | Containers | Cost | Notes |
| --- | --- | --- | --- |
| **A. Keep GitHub Pages** (static only) | No | Free | No server, so no real `/health` (version, commit, DB reachability), no request logs, and one Pages site per repository, so no separate staging |
| **B. Render web services (image from GHCR) + two Supabase projects** | Yes | Free | Runs our image by digest; deploy hooks accept an image URL; health-check path; log viewer; HTTPS. Free instances sleep after 15 minutes idle (cold start ~30–60 s) and share 750 instance-hours a month |
| **C. Fly.io** | Yes | Free allowance, card required | Fast cold starts and regions close to users; needs a credit card on file, which not every teammate has |
| **D. Vercel/Netlify for the front end** | No (static) | Free | Preview deploys per PR are nice, but the same static-only limits as A; health and logs would need serverless functions |
| **E. Self-host Supabase in containers on a VM** | Yes | ≥ $5/month | Everything in our control, but we would run Postgres backups, upgrades and security ourselves |

## Decision

**Option B.**

- **Image:** one multi-stage image (`Dockerfile`) with the web export and a dependency-free Node server, pushed to
  GitHub Container Registry (free for public repositories) on every merge, tagged `sha-<commit>`. Releases add a
  version tag (`1.0.0`) to the same image, and every deploy references the image by digest, so production runs
  exactly what staging tested.
- **Hosting:** two Render free web services from that image, `munchie-staging` and `munchie`, each with its own
  environment variables and `/health` as the health-check path. Auto-deploy is off; only GitHub Actions deploys,
  through a per-service deploy hook stored as an environment secret. Nobody deploys from a laptop.
- **Database:** two Supabase free projects. The original hosted project is production; a new project is staging.
  Migrations run in the pipeline with `supabase db push` before each deploy: staging with `--include-seed`
  (demo menu items) plus a smoke-test account, production never seeded.
- **Promotion gate:** `release.yml` runs on a `v*` tag, refuses a commit without a green staging smoke run, and the
  `production` GitHub Environment requires a team reviewer's approval (available on our public repository). A ruleset
  stops release tags from being moved or deleted, and the workflow refuses tags not on `main`.
- **Split:** the parts we run (web app and server) are containerized. Supabase stays managed; for local
  development `docker-compose.yml` runs the equivalent open-source services (Postgres, GoTrue, PostgREST, Storage,
  Mailpit) so the whole system still starts with one command.

## Consequences

- **Cold starts.** Free Render services sleep when idle. Production is kept warm by the uptime monitor's request every
  10 minutes; staging sleeps, and the deploy step waits up to 15 minutes for it. Wake production before presenting
  (open `/health`).
- **Free-tier limits.** 750 Render instance-hours a month across the workspace: an always-warm production uses about
  720, so staging must be allowed to sleep. Supabase free projects pause after a week without traffic; the uptime
  monitor keeps production active, and a paused staging project is restored from the dashboard.
- **Data location.** All data (members, posts, photos) stays in the Supabase projects, in the US region each was
  created in; the Render services store nothing. Create the Render services in the US region closest to the
  Supabase projects. Browsers talk to Supabase directly, so a region mismatch only affects `/health` latency.
- **Build once, deploy many** required moving the Supabase settings from build time (`EXPO_PUBLIC_*`) to runtime:
  the server injects them into `index.html`. Phone builds still use `EXPO_PUBLIC_*`.
- **GitHub Pages** no longer receives deploys; the README links the Render production URL.
- **Rollback** puts back a previous image tag (seconds of work, a deploy of a minute or two). Database migrations
  are not rolled back automatically; migrations must stay additive so the previous image keeps working, and a bad
  migration is fixed forward ([runbook](RUNBOOK.md#if-a-migration-fails-or-has-already-run)).
- **Cost:** $0. Moving off the free tiers (Render Starter $7/month, Supabase Pro $25/month) would remove the cold
  starts and the pausing, and add daily database backups.
