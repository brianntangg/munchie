import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { loadPostingRules } from '../posting-rules';

const mockMaybeSingle = jest.fn<() => Promise<unknown>>();
jest.mock('../supabase', () => ({
  supabase: { from: () => ({ select: () => ({ maybeSingle: () => mockMaybeSingle() }) }) },
}));

beforeEach(() => { jest.resetAllMocks(); });

describe('loadPostingRules', () => {
  it('returns whether posting windows are enforced and the grace period', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { enforce_posting_windows: true, posting_grace_minutes: 30 }, error: null });
    await expect(loadPostingRules()).resolves.toEqual({ enforced: true, graceMinutes: 30 });
  });

  it('blocks nothing in the app when the settings cannot be read, leaving the rule to the database', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(loadPostingRules()).resolves.toEqual({ enforced: false, graceMinutes: 0 });
  });
});
