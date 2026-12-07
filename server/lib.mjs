// Pure helpers for the web server, kept separate so they are unit tested without opening a port.
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

// One JSON object per line, so the host's log search can filter by any field.
// Callers pass only fields that are safe to log: never tokens, passwords, emails or query strings.
export function createLogger({ level = 'info', write = (line) => process.stdout.write(line + '\n'), base = {} } = {}) {
  const min = LEVELS[level] ?? LEVELS.info;
  const log = (lvl, msg, fields = {}) => {
    if (LEVELS[lvl] < min) return;
    write(JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...base, ...fields }));
  };
  return {
    debug: (msg, fields) => log('debug', msg, fields),
    info: (msg, fields) => log('info', msg, fields),
    warn: (msg, fields) => log('warn', msg, fields),
    error: (msg, fields) => log('error', msg, fields),
  };
}

// Reuses an incoming request ID (from the host's proxy) when it looks safe, otherwise makes a new one.
export function requestId(header) {
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === 'string' && /^[A-Za-z0-9._-]{8,128}$/.test(value) ? value : randomUUID();
}

export function levelFor(status) {
  if (status >= 500) return 'error';
  if (status >= 400) return 'warn';
  return 'info';
}

// The path only: query strings can carry tokens, so they never reach the logs.
export function logPath(url = '/') {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

// Settings the browser app reads at runtime, so one image runs against staging or production.
// Only public values: the Supabase URL and its publishable key are meant to be shipped to browsers.
export function publicConfig(env) {
  return {
    supabaseUrl: env.SUPABASE_URL || '',
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',
    environment: env.APP_ENV || 'local',
    version: env.APP_VERSION || 'dev',
    commit: env.GIT_SHA || 'unknown',
  };
}

// Puts the config before the app's first script. `<` is escaped so a value can never close the script tag.
export function injectConfig(html, config) {
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  const tag = `<script>window.__MUNCHIE_CONFIG__=${json};</script>`;
  const at = html.indexOf('<script');
  if (at !== -1) return html.slice(0, at) + tag + html.slice(at);
  return html.includes('</head>') ? html.replace('</head>', `${tag}</head>`) : tag + html;
}

// Maps a URL path to a file inside root, or null if it would escape root.
export function resolveFile(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(logPath(urlPath));
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
  return file === root || file.startsWith(root + path.sep) ? file : null;
}

// Paths without a file extension are app routes (for example /profile/abc), served by index.html.
export function isAppRoute(urlPath) {
  return !path.posix.extname(logPath(urlPath));
}

export const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

export function contentType(file) {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

// Hashed bundles never change, so browsers may keep them; everything else is revalidated.
export function cacheControl(urlPath) {
  return logPath(urlPath).startsWith('/_expo/static/') ? 'public, max-age=31536000, immutable' : 'no-cache';
}

// Asks PostgREST to run public.health(), which proves the API can reach Postgres. SUPABASE_INTERNAL_URL is for
// docker compose, where the browser's URL (localhost) is not reachable from inside the container.
export async function checkDatabase(env, fetchImpl = fetch, timeoutMs = 3000) {
  const base = env.SUPABASE_INTERNAL_URL || env.SUPABASE_URL;
  if (!base || !env.SUPABASE_PUBLISHABLE_KEY) return { reachable: false, reason: 'not configured' };
  const started = Date.now();
  try {
    const res = await fetchImpl(`${base.replace(/\/$/, '')}/rest/v1/rpc/health`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok
      ? { reachable: true, latency_ms: Date.now() - started }
      : { reachable: false, reason: `HTTP ${res.status}` };
  } catch (error) {
    return { reachable: false, reason: error?.name === 'TimeoutError' ? 'timeout' : 'unreachable' };
  }
}

export function healthBody(env, db, startedAt, now = Date.now()) {
  return {
    status: db.reachable ? 'ok' : 'degraded',
    version: env.APP_VERSION || 'dev',
    commit: env.GIT_SHA || 'unknown',
    environment: env.APP_ENV || 'local',
    database: db.reachable ? 'reachable' : 'unreachable',
    ...(db.reachable ? { database_latency_ms: db.latency_ms } : { database_error: db.reason }),
    uptime_s: Math.round((now - startedAt) / 1000),
  };
}
