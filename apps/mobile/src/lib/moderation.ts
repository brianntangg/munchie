import { supabase } from './supabase';

export const MAX_REASON_LENGTH = 280;

// A report on one post or one comment, as a moderator sees it in the review queue.
export type Report = {
  id: string;
  reason: string;
  createdAt: string;
  reporterName: string;
  post: { id: string; caption: string; authorName: string; hallName: string } | null;
  comment: { id: string; body: string; authorName: string; postId: string } | null;
};

export function reasonError(reason: string): string {
  const trimmed = reason.trim();
  if (!trimmed) return 'Say why you are reporting this.';
  if ([...trimmed].length > MAX_REASON_LENGTH) return `Keep the reason to ${MAX_REASON_LENGTH} characters or fewer.`;
  return '';
}

async function report(target: { post_id: string } | { comment_id: string }, reason: string): Promise<void> {
  const problem = reasonError(reason);
  if (problem) throw new Error(problem);
  const { error } = await supabase.from('reports').insert({ ...target, reason: reason.trim() });
  // 23505: this member already reported it. That is fine: the first report is still waiting for a moderator.
  if (error?.code === '23505') throw new Error('You already reported this. A moderator will review it.');
  if (error) throw error;
}

export const reportPost = (postId: string, reason: string) => report({ post_id: postId }, reason);
export const reportComment = (commentId: string, reason: string) => report({ comment_id: commentId }, reason);

// Whether the signed-in member can review reports. False if it cannot be checked.
export async function isModerator(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_moderator');
  return !error && data === true;
}

type ReportRow = {
  id: string; reason: string; created_at: string;
  profiles: { display_name: string } | null;
  posts: { id: string; caption: string; profiles: { display_name: string } | null; dining_halls: { name: string } | null } | null;
  comments: { id: string; body: string; post_id: string; profiles: { display_name: string } | null } | null;
};

// Every open report, oldest first. Only moderators can read reports; for anyone else this is empty.
export async function loadReports(): Promise<Report[]> {
  const { data, error } = await supabase.from('reports')
    .select('id, reason, created_at, profiles!reports_reporter_id_fkey(display_name), posts(id, caption, profiles(display_name), dining_halls(name)), comments(id, body, post_id, profiles(display_name))')
    .order('created_at');
  if (error) throw error;
  return (data as unknown as ReportRow[]).map((row) => ({
    id: row.id,
    reason: row.reason,
    createdAt: row.created_at,
    reporterName: row.profiles?.display_name ?? 'A member',
    post: row.posts ? { id: row.posts.id, caption: row.posts.caption, authorName: row.posts.profiles?.display_name ?? 'A member', hallName: row.posts.dining_halls?.name ?? '' } : null,
    comment: row.comments ? { id: row.comments.id, body: row.comments.body, authorName: row.comments.profiles?.display_name ?? 'A member', postId: row.comments.post_id } : null,
  }));
}

// Keeps the content and closes the report.
export async function dismissReport(id: string): Promise<void> {
  const { error } = await supabase.from('reports').delete().eq('id', id);
  if (error) throw error;
}

// Removes the reported post or comment for everyone; its reports go with it. A post's photo files are then unused,
// and the daily upload cleanup deletes them.
export async function removeReported(report: Pick<Report, 'post' | 'comment'>): Promise<void> {
  const [table, id] = report.post ? ['posts', report.post.id] as const : ['comments', report.comment!.id] as const;
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error('It was already removed, or you are not a moderator.');
}

// The queue after `removed`'s content was taken down: every report about the same post or comment is gone, and so is
// every report about a comment on a removed post, since deleting a post deletes its comments and their reports.
export function reportsAfterRemoval<T extends Pick<Report, 'id' | 'post' | 'comment'>>(reports: T[], removed: Pick<Report, 'id' | 'post' | 'comment'>): T[] {
  return reports.filter((other) => other.id !== removed.id
    && !(removed.post && (other.post?.id === removed.post.id || other.comment?.postId === removed.post.id))
    && !(removed.comment && other.comment?.id === removed.comment.id));
}
