import path from 'node:path';
import { expect, test } from '@playwright/test';
import { env, openSignedIn, rest, signIn } from './env';

// The most important journey: a member posts a meal photo and it is stored and shown in the feed.
// Writes data, so it runs on staging only (@writes); the post is removed afterwards.
test('a member posts a meal photo and it appears in the feed @writes', async ({ page }) => {
  const session = await signIn();
  const caption = `Smoke test ${new Date().toISOString()}`;
  let postId: string | undefined;
  try {
    await openSignedIn(page, session, '/new-post');
    await page.getByText('Rand', { exact: true }).or(page.getByText('✓ Rand')).first().click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByText('Choose from library').click();
    await (await chooser).setFiles(path.join(import.meta.dirname, '..', 'fixtures', 'meal.jpg'));
    await page.getByText('Done', { exact: true }).first().click();
    await page.getByPlaceholder('What’s good today?').fill(caption);
    await page.getByText('Post meal', { exact: true }).click();

    // Back on the feed, with the new post's photo shown.
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.getByRole('img', { name: caption })).toBeVisible({ timeout: 30_000 });

    // Stored: the post row exists for this member, with its photo.
    type Row = { id: string; author_id: string; photo_path: string };
    let rows: Row[] = [];
    await expect.poll(async () => {
      const res = await rest(`posts?select=id,author_id,photo_path&caption=eq.${encodeURIComponent(caption)}`, session.access_token);
      rows = res.ok ? ((await res.json()) as Row[]) : [];
      return rows.length;
    }, { timeout: 15_000 }).toBe(1);
    expect(rows[0].author_id).toBe(session.user.id);
    expect(rows[0].photo_path).toBeTruthy();
    postId = rows[0].id;
  } finally {
    // Clean up with the service key so staging does not fill with smoke posts. Skipped when no key is given.
    if (env.serviceKey) {
      const filter = postId ? `id=eq.${postId}` : `caption=eq.${encodeURIComponent(caption)}`;
      const del = await rest(`posts?${filter}&select=photo_path`, env.serviceKey, { method: 'DELETE', headers: { prefer: 'return=representation' } }, env.serviceKey);
      const removed = del.ok ? ((await del.json()) as { photo_path: string }[]) : [];
      const paths = removed.map((row) => row.photo_path).filter(Boolean);
      if (paths.length) {
        await fetch(`${env.supabaseUrl}/storage/v1/object/food-photos`, {
          method: 'DELETE',
          headers: { apikey: env.serviceKey, authorization: `Bearer ${env.serviceKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ prefixes: paths }),
        });
      }
    }
  }
});
