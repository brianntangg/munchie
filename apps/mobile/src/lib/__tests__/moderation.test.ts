import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { dismissReport, isModerator, loadReports, reasonError, removeReported, reportComment, reportPost, reportsAfterRemoval } from '../moderation';

// A chainable fake query. Calls are recorded in mockCalls; awaiting a query resolves to mockResult().
type AsyncCall = () => Promise<unknown>;
const mockCalls = jest.fn<(...args: unknown[]) => void>();
const mockResult = jest.fn<AsyncCall>();
const mockInsert = jest.fn<(row: unknown) => Promise<unknown>>();
const mockRpc = jest.fn<(name: string) => Promise<unknown>>();
jest.mock('../supabase', () => {
  const query: Record<string, unknown> = {
    insert: (row: unknown) => mockInsert(row),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => mockResult().then(resolve, reject),
  };
  for (const method of ['select', 'order', 'delete', 'eq']) query[method] = (...args: unknown[]) => { mockCalls(method, ...args); return query; };
  return { supabase: { from: (table: string) => { mockCalls('from', table); return query; }, rpc: (name: string) => mockRpc(name) } };
});

beforeEach(() => {
  jest.resetAllMocks();
  mockInsert.mockResolvedValue({ error: null });
});

describe('reasonError', () => {
  it('needs a reason of at most 280 characters', () => {
    expect(reasonError('Not food')).toBe('');
    expect(reasonError('   ')).toBe('Say why you are reporting this.');
    expect(reasonError('x'.repeat(281))).toMatch('280 characters');
  });
});

describe('reportPost and reportComment', () => {
  it('saves a trimmed reason against the post or the comment', async () => {
    await reportPost('post-1', '  Not food ');
    await reportComment('comment-1', 'Rude');
    expect(mockInsert).toHaveBeenNthCalledWith(1, { post_id: 'post-1', reason: 'Not food' });
    expect(mockInsert).toHaveBeenNthCalledWith(2, { comment_id: 'comment-1', reason: 'Rude' });
  });

  it('rejects an empty reason without calling the database', async () => {
    await expect(reportPost('post-1', ' ')).rejects.toThrow('Say why');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('explains a second report of the same thing', async () => {
    mockInsert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
    await expect(reportPost('post-1', 'Again')).rejects.toThrow('You already reported this');
  });

  it('passes other errors through', async () => {
    mockInsert.mockResolvedValue({ error: new Error('offline') });
    await expect(reportComment('comment-1', 'Rude')).rejects.toThrow('offline');
  });
});

describe('isModerator', () => {
  it('is true only when the database says so', async () => {
    mockRpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null }).mockResolvedValueOnce({ data: null, error: new Error('x') });
    expect(await isModerator()).toBe(true);
    expect(await isModerator()).toBe(false);
    expect(await isModerator()).toBe(false);
    expect(mockRpc).toHaveBeenCalledWith('is_moderator');
  });
});

describe('loadReports', () => {
  it('returns each report with what was reported, oldest first', async () => {
    mockResult.mockResolvedValue({ error: null, data: [
      { id: 'r1', reason: 'Not food', created_at: 't1', profiles: { display_name: 'Ana' }, posts: { id: 'p1', caption: 'Lunch', profiles: { display_name: 'Ben' }, dining_halls: { name: 'Rand' } }, comments: null },
      { id: 'r2', reason: 'Rude', created_at: 't2', profiles: null, posts: null, comments: { id: 'c1', body: 'Ugh', post_id: 'p1', profiles: { display_name: 'Cy' } } },
    ] });
    expect(await loadReports()).toEqual([
      { id: 'r1', reason: 'Not food', createdAt: 't1', reporterName: 'Ana', post: { id: 'p1', caption: 'Lunch', authorName: 'Ben', hallName: 'Rand' }, comment: null },
      { id: 'r2', reason: 'Rude', createdAt: 't2', reporterName: 'A member', post: null, comment: { id: 'c1', body: 'Ugh', authorName: 'Cy', postId: 'p1' } },
    ]);
    expect(mockCalls).toHaveBeenCalledWith('order', 'created_at');
  });

  it('passes errors through', async () => {
    mockResult.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(loadReports()).rejects.toThrow('offline');
  });
});

describe('dismissReport and removeReported', () => {
  it('dismisses a report by deleting it', async () => {
    mockResult.mockResolvedValue({ error: null });
    await dismissReport('r1');
    expect(mockCalls).toHaveBeenCalledWith('from', 'reports');
    expect(mockCalls).toHaveBeenCalledWith('eq', 'id', 'r1');
  });

  it('removes a reported post or comment', async () => {
    mockResult.mockResolvedValue({ data: [{ id: 'x' }], error: null });
    await removeReported({ post: { id: 'p1', caption: '', authorName: '', hallName: '' }, comment: null });
    await removeReported({ post: null, comment: { id: 'c1', body: '', authorName: '', postId: 'p1' } });
    expect(mockCalls).toHaveBeenCalledWith('from', 'posts');
    expect(mockCalls).toHaveBeenCalledWith('from', 'comments');
  });

  it('says so when nothing was removed', async () => {
    mockResult.mockResolvedValue({ data: [], error: null });
    await expect(removeReported({ post: { id: 'p1', caption: '', authorName: '', hallName: '' }, comment: null })).rejects.toThrow('already removed');
  });

  it('passes errors through', async () => {
    mockResult.mockResolvedValue({ data: null, error: new Error('denied') });
    await expect(dismissReport('r1')).rejects.toThrow('denied');
    await expect(removeReported({ post: null, comment: { id: 'c1', body: '', authorName: '', postId: 'p1' } })).rejects.toThrow('denied');
  });
});

describe('reportsAfterRemoval', () => {
  const onPost = (id: string, postId: string) => ({ id, post: { id: postId, caption: '', authorName: 'A', hallName: 'Rand' }, comment: null });
  const onComment = (id: string, commentId: string, postId: string) => ({ id, post: null, comment: { id: commentId, body: 'x', authorName: 'B', postId } });

  it("drops a removed post's reports and the reports on its comments", () => {
    const reports = [onPost('r1', 'p1'), onPost('r2', 'p1'), onComment('r3', 'c1', 'p1'), onPost('r4', 'p2'), onComment('r5', 'c2', 'p2')];
    expect(reportsAfterRemoval(reports, reports[0]).map((r) => r.id)).toEqual(['r4', 'r5']);
  });

  it("drops a removed comment's reports but keeps its post's", () => {
    const reports = [onComment('r1', 'c1', 'p1'), onComment('r2', 'c1', 'p1'), onComment('r3', 'c2', 'p1'), onPost('r4', 'p1')];
    expect(reportsAfterRemoval(reports, reports[0]).map((r) => r.id)).toEqual(['r3', 'r4']);
  });
});
