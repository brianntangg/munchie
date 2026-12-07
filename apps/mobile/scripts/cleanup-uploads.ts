// Removes photos that never became part of a post (#38). Run on a schedule by .github/workflows/cleanup-uploads.yml:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/cleanup-uploads.ts
// public.stale_uploads lists only files with no post that are older than MIN_AGE_HOURS (default 24), so photos in a
// post are never touched and an upload still in progress is left alone. Files are deleted through the Storage API, so
// the file and its record go together.

type Fetch = typeof fetch;
const BATCH = 100;

export async function cleanupUploads({ url, serviceKey, minAgeHours = 24, fetchImpl = fetch }: { url: string; serviceKey: string; minAgeHours?: number; fetchImpl?: Fetch }): Promise<{ deleted: number }> {
  const base = url.replace(/\/$/, '');
  const headers = { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' };
  const listed = await fetchImpl(`${base}/rest/v1/rpc/stale_uploads`, { method: 'POST', headers, body: JSON.stringify({ min_age_hours: minAgeHours }) });
  if (!listed.ok) throw new Error(`Listing unused uploads failed: HTTP ${listed.status} ${await listed.text()}`);
  const names = (await listed.json()) as string[];
  let deleted = 0;
  for (let i = 0; i < names.length; i += BATCH) {
    const removed = await fetchImpl(`${base}/storage/v1/object/food-photos`, { method: 'DELETE', headers, body: JSON.stringify({ prefixes: names.slice(i, i + BATCH) }) });
    if (!removed.ok) throw new Error(`Deleting unused uploads failed after ${deleted}: HTTP ${removed.status} ${await removed.text()}`);
    deleted += ((await removed.json()) as unknown[]).length;
  }
  return { deleted };
}

// Run directly (not when imported by a test).
if (process.argv[1]?.endsWith('cleanup-uploads.ts')) {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  const minAgeHours = Number(process.env.MIN_AGE_HOURS || 24);
  cleanupUploads({ url, serviceKey, minAgeHours })
    .then(({ deleted }) => console.log(`Deleted ${deleted} unused photo${deleted === 1 ? '' : 's'} older than ${minAgeHours} hours.`))
    .catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
}
