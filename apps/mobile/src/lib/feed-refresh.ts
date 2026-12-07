// Feed Refresh — Automatic: the feed reloads when the app comes back to the foreground, but not if it was loaded
// moments ago, so flipping between apps doesn't send a request every time.
export const REFRESH_AFTER_MS = 30_000;

// Whether a feed last loaded at `lastLoadedAt` (ms since epoch, or null if it never loaded) should reload now.
export function shouldRefreshOnReturn(lastLoadedAt: number | null, now: number, after = REFRESH_AFTER_MS): boolean {
  return lastLoadedAt === null || now - lastLoadedAt >= after;
}
