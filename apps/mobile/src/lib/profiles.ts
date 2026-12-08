import { supabase } from './supabase';

export type Profile = { id: string; displayName: string; postCount: number; followerCount: number; followingCount: number };

// Counts use head-only queries, so no post or follow rows are downloaded.
const count = (table: 'posts' | 'follows', column: string, id: string) =>
  supabase.from(table).select('*', { count: 'exact', head: true }).eq(column, id);

// Returns null when no member has this id, so the screen can say the student was not found.
export async function loadProfile(id: string): Promise<Profile | null> {
  const [profile, posts, followers, following] = await Promise.all([
    supabase.from('profiles').select('id, display_name').eq('id', id).maybeSingle(),
    count('posts', 'author_id', id),
    count('follows', 'followee_id', id),
    count('follows', 'follower_id', id),
  ]);
  const error = profile.error || posts.error || followers.error || following.error;
  if (error) throw error;
  if (!profile.data) return null;
  return {
    id: profile.data.id,
    displayName: profile.data.display_name,
    postCount: posts.count ?? 0,
    followerCount: followers.count ?? 0,
    followingCount: following.count ?? 0,
  };
}

export function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export const DISPLAY_NAME_MAX = 40;

// Same rule as the database check: 1-40 characters after trimming. Returns an error message, or '' when the name is fine.
export function displayNameError(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a display name.';
  // Count characters the way the database does (code points), so an emoji counts once, not twice (review of #87).
  if ([...trimmed].length > DISPLAY_NAME_MAX) return `Use ${DISPLAY_NAME_MAX} characters or fewer.`;
  return '';
}

// Saves the signed-in member's new name and returns it trimmed. Row-level security only lets members change their own profile.
export async function updateDisplayName(id: string, name: string): Promise<string> {
  const problem = displayNameError(name);
  if (problem) throw new Error(problem);
  const trimmed = name.trim();
  const { data, error } = await supabase.from('profiles').update({ display_name: trimmed }).eq('id', id).select('display_name').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Your profile could not be updated. Sign out and back in, then try again.');
  return data.display_name;
}
