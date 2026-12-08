// The scheduled upload cleanup (#38) against local Supabase: an unused photo is removed and a post's photo is kept.
// Uses the local Supabase service role key (LOCAL_SERVICE_ROLE_KEY in .env.local, from `supabase status -o env`);
// tests refuse to run against anything but local Supabase (see helpers.ts).
import { beforeAll, expect, test } from '@jest/globals';
import { cleanupUploads } from './cleanup-uploads';
import { jpeg, signIn, type Member } from './helpers';

// Read through a local reference: Expo's Babel preset rewrites direct process.env.EXPO_PUBLIC_* reads.
const env = process.env;
const url = env.EXPO_PUBLIC_SUPABASE_URL!;
const serviceKey = env.LOCAL_SERVICE_ROLE_KEY ?? '';
let member: Member;

beforeAll(async () => {
  if (!serviceKey) throw new Error('Add LOCAL_SERVICE_ROLE_KEY (SERVICE_ROLE_KEY from `supabase status -o env`) to apps/mobile/.env.local');
  member = await signIn('cleanup');
});

const upload = async (path: string) => expect((await member.api.storage.from('food-photos').upload(path, jpeg, { contentType: 'image/jpeg' })).error).toBeNull();
const exists = async (path: string) => !(await member.api.storage.from('food-photos').createSignedUrl(path, 60)).error;

test('removes an unused upload, keeps a posted photo, and reports how many it removed', async () => {
  const unused = `${member.id}/${crypto.randomUUID()}.jpg`;
  const postId = crypto.randomUUID();
  const posted = `${member.id}/${postId}.jpg`;
  await upload(unused);
  await upload(posted);
  const { data: hall } = await member.api.from('dining_halls').select('id').limit(1).single();
  expect((await member.api.from('posts').insert({ id: postId, author_id: member.id, dining_hall_id: hall!.id, photo_path: posted })).error).toBeNull();

  // The default 24-hour cutoff keeps both: the unused file is too new to be an abandoned upload.
  await cleanupUploads({ url, serviceKey });
  expect(await exists(unused)).toBe(true);

  // With no minimum age the unused file goes; the posted one stays.
  const { deleted } = await cleanupUploads({ url, serviceKey, minAgeHours: 0 });
  expect(deleted).toBeGreaterThanOrEqual(1);
  expect(await exists(unused)).toBe(false);
  expect(await exists(posted)).toBe(true);
});

test('fails clearly with a key that is not the service role', async () => {
  await expect(cleanupUploads({ url, serviceKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY! })).rejects.toThrow('Listing unused uploads failed');
});
