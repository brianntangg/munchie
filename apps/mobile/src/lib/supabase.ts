import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// The container's web server injects window.__MUNCHIE_CONFIG__ at runtime, so one build runs against staging or
// production. Expo builds (phone, local web) use the EXPO_PUBLIC_ variables baked in at build time instead.
export type RuntimeConfig = { supabaseUrl?: string; supabasePublishableKey?: string; environment?: string; version?: string; commit?: string };
export const runtimeConfig: RuntimeConfig = (globalThis as { __MUNCHIE_CONFIG__?: RuntimeConfig }).__MUNCHIE_CONFIG__ ?? {};
const url = runtimeConfig.supabaseUrl || process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = runtimeConfig.supabasePublishableKey || process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const isConfigured = Boolean(url && key);
// The setup screen handles missing configuration without crashing on import.
export const supabase = createClient<Database>(url || 'http://127.0.0.1:54321', key || 'not-configured', {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
export function message(error: unknown) {
  return error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Something went wrong. Please try again.';
}
