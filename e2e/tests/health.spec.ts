import { expect, test } from '@playwright/test';
import { env } from './env';

test('health endpoint reports the deployed build and a reachable database', async ({ request }) => {
  const res = await request.get('/health');
  const body = await res.json();
  expect(res.status(), JSON.stringify(body)).toBe(200);
  expect(body.status).toBe('ok');
  expect(body.database).toBe('reachable');
  if (env.expectedCommit) expect(body.commit).toBe(env.expectedCommit);
  if (env.expectedVersion) expect(body.version).toBe(env.expectedVersion);
  expect(res.headers()['x-request-id']).toBeTruthy();
});
