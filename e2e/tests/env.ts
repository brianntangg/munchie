import { expect, type Page } from '@playwright/test';

export const env = {
  baseUrl: process.env.BASE_URL || 'http://localhost:8080',
  supabaseUrl: (process.env.SUPABASE_URL || 'http://localhost:54321').replace(/\/$/, ''),
  supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  email: process.env.SMOKE_EMAIL || '',
  password: process.env.SMOKE_PASSWORD || '',
  expectedCommit: process.env.EXPECTED_COMMIT || '',
  expectedVersion: process.env.EXPECTED_VERSION || '',
};

export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string } };

// Signs the smoke account in through the Auth API, as the app's session restore would.
export async function signIn(): Promise<Session> {
  expect(env.email && env.password && env.supabaseKey, 'SMOKE_EMAIL, SMOKE_PASSWORD and SUPABASE_PUBLISHABLE_KEY must be set').toBeTruthy();
  const res = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.supabaseKey, 'content-type': 'application/json' },
    body: JSON.stringify({ email: env.email, password: env.password }),
  });
  expect(res.status, 'the smoke account can sign in').toBe(200);
  return (await res.json()) as Session;
}

// supabase-js keeps the session in localStorage under sb-<first part of the host>-auth-token.
export async function openSignedIn(page: Page, session: Session, path = '/') {
  const key = `sb-${new URL(env.supabaseUrl).hostname.split('.')[0]}-auth-token`;
  await page.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [key, JSON.stringify(session)] as const);
  await page.goto(path);
}

export async function rest(path: string, token: string, init: RequestInit = {}, key = env.supabaseKey) {
  return fetch(`${env.supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers || {}) },
  });
}
