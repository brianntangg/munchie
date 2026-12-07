import { supabase } from './supabase';

export const MIN_SCORE = 1;
export const MAX_SCORE = 5;

// Whole numbers 1–5. The rating screen uses this to enable Submit; the database enforces the same rule.
export function isValidScore(score: number): boolean {
  return Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE;
}

// Saves the signed-in member's rating for a dish. Rating the same dish again replaces the old score.
export async function submitRating({ menuItemId, score }: { menuItemId: string; score: number }): Promise<void> {
  if (!isValidScore(score)) throw new Error(`Choose a score from ${MIN_SCORE} to ${MAX_SCORE}.`);
  const { error } = await supabase.from('ratings').insert({ menu_item_id: menuItemId, score });
  if (!error) return;
  // 23505: this member already rated the dish, so change their existing score instead.
  if (error.code !== '23505') throw error;
  // Name the member's own row as well as relying on row-level security, so a policy change could never let
  // this rewrite other members' scores (review of #56).
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) throw new Error('Sign in to rate this dish.');
  const { data: updated, error: updateError } = await supabase.from('ratings').update({ score }).eq('menu_item_id', menuItemId).eq('author_id', session.user.id).select('id');
  if (updateError) throw updateError;
  // An update that matches no row is not an error to the API, so check that the score was really changed (review of #56).
  if (!updated?.length) throw new Error('Your rating was not saved. Please try again.');
}

// The signed-in member's current score for a dish, or null if they have not rated it.
export async function loadMyRating(menuItemId: string): Promise<number | null> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return null;
  const { data, error } = await supabase.from('ratings').select('score').eq('menu_item_id', menuItemId).eq('author_id', session.user.id).maybeSingle();
  if (error) throw error;
  return data?.score ?? null;
}

// The API returns at most this many rows per request (max_rows in supabase/config.toml).
const PAGE_ROWS = 1000;

// Average score and number of ratings for a dish; the average is null when nobody has rated it.
// Reads every score page by page, ordered by id so no rating is counted twice or skipped (review of #56).
export async function loadAverage(menuItemId: string): Promise<{ average: number | null; count: number }> {
  let sum = 0;
  let count = 0;
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase.from('ratings').select('score').eq('menu_item_id', menuItemId).order('id').range(from, from + PAGE_ROWS - 1);
    if (error) throw error;
    for (const row of data) sum += row.score;
    count += data.length;
    if (data.length < PAGE_ROWS) break;
  }
  return { average: count ? sum / count : null, count };
}

export type RatingSummary = { average: number; count: number };

// "4.2 ★ (12)", or "No ratings yet" for a dish or hall nobody has rated.
export function formatAverage(summary: RatingSummary | null | undefined): string {
  if (!summary || !summary.count) return 'No ratings yet';
  return `${summary.average.toFixed(1)} ★ (${summary.count})`;
}

type SummaryRow = { average: number | null; rating_count: number | null };
const toSummaries = <K extends string>(rows: (SummaryRow & Record<K, string | null>)[], key: K) => {
  const summaries: Record<string, RatingSummary> = {};
  for (const row of rows) {
    const id = row[key];
    if (id && row.average !== null && row.rating_count) summaries[id] = { average: row.average, count: row.rating_count };
  }
  return summaries;
};

// Average and count for each dish a hall serves, in one query, keyed by dish. Dishes nobody has rated are left out.
// Filters by hall rather than listing dish IDs, which would not fit in the URL for a large hall (review of #89).
export async function loadDishRatings(hallId: string): Promise<Record<string, RatingSummary>> {
  const { data, error } = await supabase.from('dish_ratings').select('menu_item_id, average, rating_count').eq('dining_hall_id', hallId);
  if (error) throw error;
  return toSummaries(data ?? [], 'menu_item_id');
}

// Average and count for every dining hall, over all ratings of its dishes. Halls nobody has rated are left out.
export async function loadHallRatings(): Promise<Record<string, RatingSummary>> {
  const { data, error } = await supabase.from('hall_ratings').select('dining_hall_id, average, rating_count');
  if (error) throw error;
  return toSummaries(data ?? [], 'dining_hall_id');
}
