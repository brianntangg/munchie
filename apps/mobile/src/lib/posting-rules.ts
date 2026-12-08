import { supabase } from './supabase';

export type PostingRules = { enforced: boolean; graceMinutes: number };

// The meal posting window settings (#32). Production enforces them; local and staging turn them off for tests.
// If the settings cannot be read, nothing is blocked here: the database still applies the rule when the post is saved.
export async function loadPostingRules(): Promise<PostingRules> {
  const { data, error } = await supabase.from('app_settings').select('enforce_posting_windows, posting_grace_minutes').maybeSingle();
  if (error || !data) return { enforced: false, graceMinutes: 0 };
  return { enforced: data.enforce_posting_windows, graceMinutes: data.posting_grace_minutes };
}
