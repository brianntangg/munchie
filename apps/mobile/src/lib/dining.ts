import { supabase } from './supabase';
import type { Tables } from './database.types';
import { CAMPUS_TIME_ZONE } from './hours';

export type Hall = Tables<'dining_halls'>;

// The menu sync runs every Sunday; a menu older than 8 days means at least one sync was missed.
export const MENU_STALE_AFTER_MS = 8 * 24 * 60 * 60 * 1000;
export const HALLS_CACHE_KEY = 'munchie.dining-halls';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type SavedHalls = { halls: Hall[]; savedAt: string };
// `savedAt` is set only when the halls could not be loaded and a saved copy is shown instead.
export type HallsResult = { halls: Hall[]; savedAt: string | null };

function deviceStore(): Store | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function isHall(value: unknown): value is Hall {
  return !!value && typeof value === 'object' && typeof (value as Hall).id === 'string' && typeof (value as Hall).name === 'string';
}

// The last list of halls saved on this device, or null if there is none or it can't be read.
export function readSavedHalls(store = deviceStore()): SavedHalls | null {
  try {
    const saved: unknown = JSON.parse(store?.getItem(HALLS_CACHE_KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return null;
    const { halls, savedAt } = saved as Partial<SavedHalls>;
    if (!Array.isArray(halls) || !halls.every(isHall) || typeof savedAt !== 'string' || Number.isNaN(Date.parse(savedAt))) return null;
    return { halls, savedAt };
  } catch { return null; }
}

export function saveHalls(halls: Hall[], now: Date, store = deviceStore()): void {
  try { store?.setItem(HALLS_CACHE_KEY, JSON.stringify({ halls, savedAt: now.toISOString() })); } catch { /* Storage full or unavailable: the next load just has no saved copy. */ }
}

// Halls in name order. Each successful load is saved on the device; if a load fails, the saved copy is returned
// with the time it was saved, and with no saved copy the error is thrown.
export async function loadHalls(now = new Date(), store = deviceStore()): Promise<HallsResult> {
  try {
    const { data, error } = await supabase.from('dining_halls').select('*').order('name');
    if (error) throw error;
    saveHalls(data, now, store);
    return { halls: data, savedAt: null };
  } catch (error) {
    const saved = readSavedHalls(store);
    if (saved) return saved;
    throw error;
  }
}

function format(date: Date, options: Intl.DateTimeFormatOptions, timeZone: string): string {
  try { return date.toLocaleString('en-US', { ...options, timeZone }); } catch { return date.toLocaleString('en-US', options); }
}

// "Menu updated Sun, Dec 6", or a warning once the menu is more than 8 days old. Null when the sync time is unknown.
export function menuFreshness(updatedAt: string | null | undefined, now = new Date(), timeZone = CAMPUS_TIME_ZONE): { stale: boolean; label: string } | null {
  const time = updatedAt ? Date.parse(updatedAt) : NaN;
  if (Number.isNaN(time)) return null;
  const day = format(new Date(time), { weekday: 'short', month: 'short', day: 'numeric' }, timeZone);
  return now.getTime() - time > MENU_STALE_AFTER_MS
    ? { stale: true, label: `Menu may be out of date · last updated ${day}` }
    : { stale: false, label: `Menu updated ${day}` };
}

// "Couldn't refresh. Showing info from Dec 6, 3:15 PM." for halls shown from the saved copy.
export function savedHallsNotice(savedAt: string, timeZone = CAMPUS_TIME_ZONE): string {
  return `Couldn't refresh. Showing info from ${format(new Date(savedAt), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, timeZone)}.`;
}
