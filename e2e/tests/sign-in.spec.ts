import { expect, test } from '@playwright/test';
import { openSignedIn, signIn } from './env';

test('the sign-in screen loads and only accepts Vanderbilt email addresses', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Munchie' })).toBeVisible();
  await page.getByPlaceholder('you@vanderbilt.edu').fill('someone@gmail.com');
  await page.getByText('Send sign-in code').click();
  await expect(page.getByText('Use your @vanderbilt.edu email address.')).toBeVisible();
});

test('a signed-in member lands on the feed', async ({ page }) => {
  const session = await signIn();
  await openSignedIn(page, session);
  await expect(page.getByText('Send sign-in code')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Feed' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Post' })).toBeVisible();
});
