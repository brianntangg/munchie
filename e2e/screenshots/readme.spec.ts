import path from 'node:path';
import { expect, test } from '@playwright/test';
import { openSignedIn, rest, signIn } from '../tests/env';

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
  // A few ratings so the averages have something to show.
  const dishes = await (await rest('menu_items?select=id&limit=6', session.access_token)).json();
  for (const [i, dish] of dishes.entries()) {
    await rest('ratings', session.access_token, { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ menu_item_id: dish.id, score: [5, 4, 4, 3, 5, 4][i] }) });
  }
  await page.goto('/dining');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('dining.png') });
  await page.getByText('View recent meals →').nth(2).click();
  await page.getByRole('button', { name: /^Fresh Mex Main/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: out('hall.png') });

  // Your own post's page: edit the caption or delete it.
  await page.goto('/');
  await page.getByRole('link', { name: 'View comments' }).first().click();
  await expect(page.getByRole('button', { name: 'Edit caption' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: out('post-page.png') });
  await page.goto('/account');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('account.png') });
});
