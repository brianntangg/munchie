import { test } from 'node:test';
import assert from 'node:assert/strict';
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

test('logger writes one JSON line with level, message and fields, and drops levels below the minimum', () => {
  const lines = [];
  const log = createLogger({ level: 'info', write: (l) => lines.push(l), base: { service: 's' } });
  log.debug('hidden');
  log.warn('slow', { request_id: 'abc12345', status: 404 });
  assert.equal(lines.length, 1);
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.level, 'warn');
  assert.equal(entry.msg, 'slow');
  assert.equal(entry.service, 's');
  assert.equal(entry.request_id, 'abc12345');
  assert.ok(Date.parse(entry.time));
});

test('request ids reuse a safe incoming header and replace anything else', () => {
  assert.equal(requestId('rndr-1234567890'), 'rndr-1234567890');
  assert.equal(requestId(['abcdefgh-1']), 'abcdefgh-1');
  assert.match(requestId('bad id with spaces'), /^[0-9a-f-]{36}$/);
  assert.match(requestId(undefined), /^[0-9a-f-]{36}$/);
  assert.match(requestId('x'.repeat(200)), /^[0-9a-f-]{36}$/);
});

test('log level follows the status code', () => {
  assert.equal(levelFor(200), 'info');
  assert.equal(levelFor(404), 'warn');
  assert.equal(levelFor(503), 'error');
});

test('logged paths never include the query string or fragment', () => {
  assert.equal(logPath('/post/1?access_token=secret'), '/post/1');
  assert.equal(logPath('/a#b'), '/a');
  assert.equal(logPath('/plain'), '/plain');
});

test('public config holds only the public Supabase settings and build info', () => {
  const config = publicConfig({
    SUPABASE_URL: 'https://x.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
    SUPABASE_SERVICE_ROLE_KEY: 'must-not-leak',
    APP_ENV: 'staging',
    APP_VERSION: '1.0.0',
    GIT_SHA: 'abc',
  });
  assert.deepEqual(config, {
    supabaseUrl: 'https://x.supabase.co',
    supabasePublishableKey: 'sb_publishable_x',
    environment: 'staging',
    version: '1.0.0',
    commit: 'abc',
  });
  assert.equal(publicConfig({}).environment, 'local');
});

test('config is injected before the first script and cannot close the script tag', () => {
  const html = '<html><head><title>t</title><script src="/a.js"></script></head></html>';
  const out = injectConfig(html, { supabaseUrl: '</script><script>alert(1)</script>' });
  assert.ok(out.indexOf('__MUNCHIE_CONFIG__') < out.indexOf('src="/a.js"'));
  assert.ok(!out.includes('</script><script>alert(1)'));
  assert.ok(injectConfig('<head></head>', {}).startsWith('<head><script>window.__MUNCHIE_CONFIG__'));
  assert.ok(injectConfig('plain', {}).startsWith('<script>'));
});

test('files resolve inside the web root and traversal is refused', () => {
  const root = path.resolve('/srv/web');
  assert.equal(resolveFile(root, '/_expo/static/a.js?x=1'), path.join(root, '_expo/static/a.js'));
  assert.equal(resolveFile(root, '/../etc/passwd'), path.join(root, 'etc/passwd'));
  assert.equal(resolveFile(root, '/%2e%2e/%2e%2e/etc/passwd'), path.join(root, 'etc/passwd'));
  assert.equal(resolveFile(root, '/%E0%A4%A'), null);
  assert.equal(resolveFile(root, '/a%00.js'), null);
});

test('extensionless paths are app routes, files are not', () => {
  assert.equal(isAppRoute('/profile/123'), true);
  assert.equal(isAppRoute('/favicon.ico'), false);
});

test('hashed bundles are cached for a year, everything else revalidates', () => {
  assert.match(cacheControl('/_expo/static/js/web/entry-abc.js'), /immutable/);
  assert.equal(cacheControl('/index.html'), 'no-cache');
});

test('database check calls the health function with the publishable key', async () => {
  let called;
  const fake = async (url, init) => {
    called = { url, init };
    return { ok: true, status: 200 };
  };
  const db = await checkDatabase({ SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_PUBLISHABLE_KEY: 'k' }, fake);
  assert.equal(db.reachable, true);
  assert.equal(called.url, 'https://x.supabase.co/rest/v1/rpc/health');
  assert.equal(called.init.headers.apikey, 'k');
  await checkDatabase({ SUPABASE_URL: 'http://localhost:54321', SUPABASE_INTERNAL_URL: 'http://gateway', SUPABASE_PUBLISHABLE_KEY: 'k' }, fake);
  assert.equal(called.url, 'http://gateway/rest/v1/rpc/health');
});

test('database check reports HTTP errors, timeouts, network failures and missing config', async () => {
  const env = { SUPABASE_URL: 'https://x', SUPABASE_PUBLISHABLE_KEY: 'k' };
  assert.deepEqual(await checkDatabase(env, async () => ({ ok: false, status: 503 })), { reachable: false, reason: 'HTTP 503' });
  const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
  assert.equal((await checkDatabase(env, async () => { throw timeout; })).reason, 'timeout');
  assert.equal((await checkDatabase(env, async () => { throw new Error('ECONNREFUSED'); })).reason, 'unreachable');
  assert.equal((await checkDatabase({}, async () => ({ ok: true }))).reason, 'not configured');
});

test('health body reports version, commit, environment and database state', () => {
  const env = { APP_VERSION: '1.0.0', GIT_SHA: 'abc', APP_ENV: 'production' };
  const ok = healthBody(env, { reachable: true, latency_ms: 12 }, 0, 61_000);
  assert.deepEqual(ok, {
    status: 'ok', version: '1.0.0', commit: 'abc', environment: 'production',
    database: 'reachable', database_latency_ms: 12, uptime_s: 61,
  });
  const down = healthBody({}, { reachable: false, reason: 'timeout' }, 0, 0);
  assert.equal(down.status, 'degraded');
  assert.equal(down.database_error, 'timeout');
  assert.equal(down.version, 'dev');
});

test('content types cover the web export and fall back to octet-stream', () => {
  assert.equal(contentType('/a/b.JS'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('/a/font.ttf'), 'font/ttf');
  assert.equal(contentType('/a/blob'), 'application/octet-stream');
});

test('every log level writes at debug', () => {
  const lines = [];
  const log = createLogger({ level: 'debug', write: (l) => lines.push(JSON.parse(l).level) });
  log.debug('a');
  log.info('b');
  log.warn('c');
  log.error('d');
  assert.deepEqual(lines, ['debug', 'info', 'warn', 'error']);
});
