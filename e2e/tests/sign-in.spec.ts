import { expect, test } from '@playwright/test';
import { env, openSignedIn, signIn } from './env';

test('the sign-in screen loads and only accepts Vanderbilt email addresses', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Munchie' })).toBeVisible();
  await page.getByPlaceholder('you@vanderbilt.edu').fill('someone@gmail.com');
  await page.getByText('Send sign-in code').click();
  await expect(page.getByText('Use your @vanderbilt.edu email address.')).toBeVisible();
});

// The grader test accounts sign in this way, so check the form itself works on the deployed app. Read-only.
test('a test account signs in through the password form (signed-in)', async ({ page }) => {
  expect(env.email && env.password, 'SMOKE_EMAIL and SMOKE_PASSWORD must be set').toBeTruthy();
  await page.goto('/');
  await page.getByText('Grader? Sign in with a password').click();
  await page.getByPlaceholder('you@vanderbilt.edu').fill(env.email);
  await page.getByPlaceholder('Test account password').fill(env.password);
  await page.getByText('Sign in', { exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Feed' })).toBeVisible();
});

test('a signed-in member lands on the feed', async ({ page }) => {
  const session = await signIn();
  await openSignedIn(page, session);
  await expect(page.getByText('Send sign-in code')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Feed' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Post' })).toBeVisible();
});
