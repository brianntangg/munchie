import path from 'node:path';
import { expect, test } from '@playwright/test';
import { openSignedIn, signIn } from '../tests/env';

const out = (name: string) => path.join(import.meta.dirname, '..', '..', 'docs', 'images', name);

test('screenshots for the README user guide', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Munchie' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: out('sign-in.png') });

  const session = await signIn();
  await openSignedIn(page, session, '/new-post');
  await page.getByText('Rand', { exact: true }).first().click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Choose from library').click();
  await (await chooser).setFiles(path.join(import.meta.dirname, '..', 'fixtures', 'meal.jpg'));
  await page.getByPlaceholder(/Search the Rand menu/).fill('Achiote');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out('post-photo.png') });
  await page.getByText('Achiote Chicken').first().click();
  await page.waitForTimeout(500);
  await page.getByText('Done', { exact: true }).first().click();
  await page.getByPlaceholder('What’s good today?').fill('Achiote chicken bowl, solid today');
  await page.screenshot({ path: out('post.png') });
  await page.getByText(/^Post meal/).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('feed.png') });
  await page.goto('/dining');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('dining.png') });
  await page.goto('/account');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('account.png') });
});
