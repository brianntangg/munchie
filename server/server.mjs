// Serves the exported web app, /health, and one JSON log line per request. No dependencies beyond Node.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  cacheControl,
  checkDatabase,
  contentType,
  createLogger,
  healthBody,
  injectConfig,
  isAppRoute,
  levelFor,
  logPath,
  publicConfig,
  requestId,
  resolveFile,
} from './lib.mjs';

const env = process.env;
const root = path.resolve(env.WEB_ROOT || path.join(import.meta.dirname, '..', 'apps', 'mobile', 'dist'));
const port = Number(env.PORT || 8080);
const startedAt = Date.now();
const log = createLogger({
  level: env.LOG_LEVEL || 'info',
  base: { service: 'munchie-web', env: env.APP_ENV || 'local', version: env.APP_VERSION || 'dev' },
});

const indexHtml = injectConfig(await readFile(path.join(root, 'index.html'), 'utf8'), publicConfig(env));

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'geolocation=(), microphone=()',
};

async function handle(req, res) {
  const url = req.url || '/';
  const route = logPath(url);

  if (route === '/health' || route === '/healthz') {
    const db = await checkDatabase(env);
    const body = healthBody(env, db, startedAt);
    res.writeHead(db.reachable ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(body));
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' });
    return res.end();
  }

  const file = resolveFile(root, url);
  if (!file) {
    res.writeHead(400);
    return res.end('Bad request');
  }
  if (route !== '/' && route !== '/index.html') {
    const info = await stat(file).catch(() => null);
    if (info?.isFile()) {
      res.writeHead(200, { 'content-type': contentType(file), 'cache-control': cacheControl(url) });
      return res.end(req.method === 'HEAD' ? undefined : await readFile(file));
    }
    if (!isAppRoute(url)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
  return res.end(req.method === 'HEAD' ? undefined : indexHtml);
}

const server = createServer(async (req, res) => {
  const id = requestId(req.headers['x-request-id'] ?? req.headers['rndr-id']);
  const started = process.hrtime.bigint();
  res.setHeader('x-request-id', id);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  res.on('finish', () => {
    const route = logPath(req.url);
    const fields = {
      request_id: id,
      method: req.method,
      path: route,
      status: res.statusCode,
      duration_ms: Number((process.hrtime.bigint() - started) / 1000000n),
    };
    // Health checks arrive every few seconds; log them only when they fail or at debug level.
    const level = route === '/health' && res.statusCode < 400 ? 'debug' : levelFor(res.statusCode);
    log[level]('request', fields);
  });
  try {
    await handle(req, res);
  } catch (error) {
    log.error('unhandled request error', { request_id: id, path: logPath(req.url), error: error?.message, stack: error?.stack });
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Internal error');
  }
});

process.on('uncaughtException', (error) => {
  log.error('uncaught exception', { error: error?.message, stack: error?.stack });
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  log.error('unhandled rejection', { error: reason instanceof Error ? reason.message : String(reason) });
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    log.info('shutting down', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}

server.listen(port, () => {
  log.info('listening', { port, commit: env.GIT_SHA || 'unknown', supabase_configured: Boolean(env.SUPABASE_URL) });
});
