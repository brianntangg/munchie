// Creates (or resets) the staging smoke-test account: a confirmed member with a password and a display name.
// Run by the staging deploy with the staging service key; never run against production.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... SMOKE_EMAIL=... SMOKE_PASSWORD=... node seed-smoke-account.mjs
const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.env.SMOKE_EMAIL || '').toLowerCase();
const password = process.env.SMOKE_PASSWORD;
if (!url || !key || !email || !password) {
  console.error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SMOKE_EMAIL and SMOKE_PASSWORD are required.');
  process.exit(1);
}
if (process.env.APP_ENV === 'production') {
  console.error('Refusing to seed a smoke account into production.');
  process.exit(1);
}
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };

async function call(path, init = {}) {
  const res = await fetch(`${url}${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path}: HTTP ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const list = await call('/auth/v1/admin/users?per_page=1000');
let user = (list.users || []).find((candidate) => candidate.email?.toLowerCase() === email);
if (user) {
  user = await call(`/auth/v1/admin/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ password, email_confirm: true }) });
  console.log('Smoke account exists; password reset.');
} else {
  user = await call('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }) });
  console.log('Smoke account created.');
}
await call('/rest/v1/profiles?on_conflict=id', {
  method: 'POST',
  headers: { prefer: 'resolution=merge-duplicates' },
  body: JSON.stringify({ id: user.id, display_name: 'Smoke Test' }),
});
console.log('Smoke account profile ready.');

// The smoke tests post a meal at whatever hour a deploy happens, so the meal posting window rule (#32) is off on
// staging, as it is locally. Production keeps it on (this script refuses to run there).
await call('/rest/v1/app_settings?id=eq.true', { method: 'PATCH', body: JSON.stringify({ enforce_posting_windows: false }) });
console.log('Posting windows off for staging tests.');
