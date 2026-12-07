# Deployment

```mermaid
flowchart LR
  dev([Developer]) -- pull request --> gh[GitHub<br/>main + Actions]
  gh -- push image<br/>sha-commit, version --> ghcr[(GitHub Container Registry<br/>ghcr.io/brianntangg/munchie)]
  gh -- deploy hook<br/>image digest --> rs
  gh -- deploy hook<br/>same digest, after approval --> rp
  gh -- supabase db push<br/>+ seed --> sdb
  gh -- supabase db push --> pdb

  subgraph staging [Staging]
    rs[Render web service<br/>munchie-staging<br/>Node server + web app<br/>/health]
    sdb[(Supabase project: staging<br/>Postgres, Auth, Storage<br/>seed + smoke account)]
  end
  subgraph production [Production]
    rp[Render web service<br/>munchie<br/>Node server + web app<br/>/health]
    pdb[(Supabase project: production<br/>Postgres, Auth, Storage<br/>real members only)]
  end

  ghcr -. pulled by .-> rs & rp
  user([Student's browser]) -- HTTPS: app --> rp
  user -- HTTPS: auth, data, photos --> pdb
  rs -- /health checks DB --> sdb
  rp -- /health checks DB --> pdb
  mon[Uptime monitor<br/>GitHub Actions, every 10 min] -- /health --> rp
  mon -- incident issue + chat --> team([Team])
  pdb -- sign-in codes<br/>custom SMTP --> mail([Vanderbilt inbox])
```

| Piece | Staging | Production |
| --- | --- | --- |
| App URL | `https://munchie-staging.onrender.com` (repo variable / `staging` env `APP_URL`) | `https://munchie.onrender.com` (repo variable `PRODUCTION_URL`) |
| Container | Render free web service running `ghcr.io/brianntangg/munchie@sha256:…` | Render free web service running the same digest, promoted |
| Deployed when | Every merge to `main` (ci.yml) | A `v*` tag, after a green staging run and a reviewer's approval (release.yml) |
| Database | Its own Supabase project, with `seed.sql` demo menu items and the smoke-test account | The original hosted Supabase project; no seed data or test accounts except the monitor account listed in the README |
| Health check | Render pings `/health`; CI waits on it after each deploy | Render pings `/health`; the uptime monitor checks it every 10 minutes |
| Logs | Render dashboard → service → **Logs** (JSON lines, searchable by `request_id`, `level`, `path`) | Same |

## The container

`Dockerfile` has two stages:

1. **build** (`node:24-alpine`): `npm ci` from the lock file, `expo export --platform web`, source maps deleted.
2. **runtime** (`node:24-alpine` with npm, npx, corepack and yarn removed): only the static export and
   `server/` (two files, no dependencies). Files are owned by root and read-only; the process runs as `node`
   (uid 1000). `HEALTHCHECK` calls `/health`.

The server (`server/server.mjs`):

- serves the web export, with `index.html` for app routes such as `/profile/<id>`;
- answers `GET /health` with the version, commit, environment and whether the database is reachable
  (`public.health()` through the REST API); 503 if not;
- writes one JSON log line per request: time, level, `request_id` (from Render's `rndr-id` header, or a new UUID,
  echoed in `X-Request-Id`), method, path without query string, status and duration. No tokens, emails or bodies;
- injects `window.__MUNCHIE_CONFIG__` (Supabase URL, publishable key, environment, version, commit) from
  environment variables, so the same image runs on staging and production ("build once, deploy many").

## Configuration

Every setting comes from environment variables. Nothing environment-specific is baked into the image.

| Variable | Where set | Example |
| --- | --- | --- |
| `SUPABASE_URL` | Render service | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Render service | `sb_publishable_…` (public by design) |
| `APP_ENV` | Render service | `staging` / `production` |
| `LOG_LEVEL` | Render service | `info` (`debug` also logs successful health checks) |
| `PORT` | Image default | `8080` |
| `APP_VERSION`, `GIT_SHA` | Baked by CI at build | `1.0.0`, full commit SHA |

There is no debug mode: the image runs `NODE_ENV=production` and the exported app is a production bundle.
Local development uses the same variables through `.env` (copied from `.env.example`) and `docker compose`.
