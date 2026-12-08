import { describe, expect, it } from '@jest/globals';
import { REFRESH_AFTER_MS, shouldRefreshOnReturn } from '../feed-refresh';

describe('shouldRefreshOnReturn', () => {
  const now = 1_000_000;

  it('waits 30 seconds between automatic refreshes', () => {
    expect(REFRESH_AFTER_MS).toBe(30_000);
  });

  it('refreshes a feed that never loaded', () => {
    expect(shouldRefreshOnReturn(null, now)).toBe(true);
  });

  it('skips a feed loaded moments ago', () => {
    expect(shouldRefreshOnReturn(now - 5_000, now)).toBe(false);
    expect(shouldRefreshOnReturn(now - (REFRESH_AFTER_MS - 1), now)).toBe(false);
  });

  it('refreshes once the feed is 30 seconds old or older', () => {
    expect(shouldRefreshOnReturn(now - REFRESH_AFTER_MS, now)).toBe(true);
    expect(shouldRefreshOnReturn(now - 10 * 60_000, now)).toBe(true);
  });

  it('accepts a custom wait', () => {
    expect(shouldRefreshOnReturn(now - 2_000, now, 1_000)).toBe(true);
    expect(shouldRefreshOnReturn(now - 500, now, 1_000)).toBe(false);
  });
});
