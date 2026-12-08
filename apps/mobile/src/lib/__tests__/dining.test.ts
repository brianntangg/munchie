import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { HALLS_CACHE_KEY, loadHalls, MENU_STALE_AFTER_MS, menuFreshness, readSavedHalls, saveHalls, savedHallsNotice, type Hall } from '../dining';

// Replace the Supabase client with a fake; awaiting the halls query resolves to mockListResult().
const mockQueryCall = jest.fn<(method: string, ...args: unknown[]) => void>();
const mockListResult = jest.fn<() => Promise<unknown>>();
jest.mock('../supabase', () => {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => mockListResult().then(resolve, reject),
  };
  for (const method of ['select', 'order']) {
    query[method] = (...args: unknown[]) => { mockQueryCall(method, ...args); return query; };
  }
  return { supabase: { from: (table: string) => { mockQueryCall('from', table); return query; } } };
});

// An in-memory stand-in for the device's localStorage.
function memoryStore(initial: Record<string, string> = {}) {
  const items = { ...initial };
  return { items, getItem: (key: string) => items[key] ?? null, setItem: (key: string, value: string) => { items[key] = value; } };
}

const hall = (id: string, name: string, menusUpdatedAt: string | null = null): Hall => ({ id, name, hours: null, menus_updated_at: menusUpdatedAt });
const NOW = new Date('2026-12-06T21:15:00Z');

beforeEach(() => {
  jest.resetAllMocks();
});

describe('loadHalls', () => {
  it('loads halls in name order and saves them on the device', async () => {
    const halls = [hall('1', 'Commons'), hall('2', 'Rand')];
    mockListResult.mockResolvedValue({ data: halls, error: null });
    const store = memoryStore();
    await expect(loadHalls(NOW, store)).resolves.toEqual({ halls, savedAt: null });
    expect(mockQueryCall.mock.calls).toEqual([['from', 'dining_halls'], ['select', '*'], ['order', 'name']]);
    expect(JSON.parse(store.items[HALLS_CACHE_KEY])).toEqual({ halls, savedAt: NOW.toISOString() });
  });

  it('shows the saved copy, with when it was saved, if the load fails', async () => {
    const halls = [hall('1', 'Commons')];
    const store = memoryStore({ [HALLS_CACHE_KEY]: JSON.stringify({ halls, savedAt: '2026-12-05T12:00:00.000Z' }) });
    mockListResult.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });
    await expect(loadHalls(NOW, store)).resolves.toEqual({ halls, savedAt: '2026-12-05T12:00:00.000Z' });
  });

  it('shows the saved copy if the request itself throws', async () => {
    const halls = [hall('1', 'Commons')];
    const store = memoryStore({ [HALLS_CACHE_KEY]: JSON.stringify({ halls, savedAt: '2026-12-05T12:00:00.000Z' }) });
    mockListResult.mockRejectedValue(new TypeError('Network request failed'));
    await expect(loadHalls(NOW, store)).resolves.toMatchObject({ halls });
  });

  it('throws the error when nothing was saved', async () => {
    const failure = new Error('Failed to fetch');
    mockListResult.mockResolvedValue({ data: null, error: failure });
    await expect(loadHalls(NOW, memoryStore())).rejects.toBe(failure);
  });

  it('still returns the halls when the device cannot save them', async () => {
    const halls = [hall('1', 'Commons')];
    mockListResult.mockResolvedValue({ data: halls, error: null });
    const store = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    await expect(loadHalls(NOW, store)).resolves.toEqual({ halls, savedAt: null });
  });

  it('works without device storage', async () => {
    mockListResult.mockResolvedValue({ data: [], error: null });
    await expect(loadHalls(NOW, undefined)).resolves.toEqual({ halls: [], savedAt: null });
  });
});

describe('readSavedHalls', () => {
  it('reads back what saveHalls wrote', () => {
    const store = memoryStore();
    saveHalls([hall('1', 'Commons')], NOW, store);
    expect(readSavedHalls(store)).toEqual({ halls: [hall('1', 'Commons')], savedAt: NOW.toISOString() });
  });

  it.each([
    ['nothing saved', undefined],
    ['broken JSON', '{'],
    ['not an object', '"halls"'],
    ['halls missing', JSON.stringify({ savedAt: NOW.toISOString() })],
    ['a hall without a name', JSON.stringify({ halls: [{ id: '1' }], savedAt: NOW.toISOString() })],
    ['no save time', JSON.stringify({ halls: [] })],
    ['an invalid save time', JSON.stringify({ halls: [], savedAt: 'yesterday' })],
  ])('ignores %s', (_, value) => {
    expect(readSavedHalls(memoryStore(value === undefined ? {} : { [HALLS_CACHE_KEY]: value }))).toBeNull();
  });

  it('returns null when storage cannot be read', () => {
    expect(readSavedHalls({ getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} })).toBeNull();
  });
});

describe('menuFreshness', () => {
  it('shows the campus day a menu was synced', () => {
    // 00:30 UTC on Dec 7 is still Sunday, Dec 6 in Nashville.
    expect(menuFreshness('2026-12-07T00:30:00Z', new Date('2026-12-07T12:00:00Z'))).toEqual({ stale: false, label: 'Menu updated Sun, Dec 6' });
  });

  it('is current up to 8 days after the sync', () => {
    const updated = new Date(NOW.getTime() - MENU_STALE_AFTER_MS).toISOString();
    expect(menuFreshness(updated, NOW)?.stale).toBe(false);
  });

  it('warns once a menu is more than 8 days old', () => {
    expect(menuFreshness('2026-11-22T06:30:00Z', NOW)).toEqual({ stale: true, label: 'Menu may be out of date · last updated Sun, Nov 22' });
  });

  it('is current for a sync time slightly ahead of the device clock', () => {
    expect(menuFreshness('2026-12-06T21:20:00Z', NOW)?.stale).toBe(false);
  });

  it.each([null, undefined, '', 'not a date'])('says nothing when the sync time is %p', (value) => {
    expect(menuFreshness(value, NOW)).toBeNull();
  });

  it('falls back to the device time zone if the campus one is unavailable', () => {
    expect(menuFreshness('2026-12-06T12:00:00Z', NOW, 'Not/A_Zone')?.label).toMatch(/^Menu updated \w{3}, Dec \d+$/);
  });
});

describe('savedHallsNotice', () => {
  it('says when the shown info was saved, in campus time', () => {
    expect(savedHallsNotice('2026-12-06T21:15:00.000Z')).toBe("Couldn't refresh. Showing info from Dec 6, 3:15 PM.");
  });
});
