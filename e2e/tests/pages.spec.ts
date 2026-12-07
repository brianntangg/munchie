import { expect, test } from '@playwright/test';
import { openSignedIn, signIn } from './env';

// Read-only: the main screens render for a signed-in member. Safe to run on production after a promotion.
for (const [name, path, text] of [
  ['Dining', '/dining', /Rand/],
  ['Friends', '/friends', /follow/i],
  ['Account', '/account', /Sign out/],
] as const) {
  test(`the ${name} screen renders`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openSignedIn(page, await signIn(), path);
    await expect(page.getByText(text).first()).toBeVisible();
    expect(errors, 'no uncaught errors in the page').toEqual([]);
  });
}
