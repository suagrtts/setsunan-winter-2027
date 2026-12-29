/// <reference types="vite/client" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

const isValidHttpUrl = (value: string): boolean => {
  if (!value || value.includes('your-project-ref')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const isValidKey = (value: string): boolean =>
  Boolean(value) && !value.includes('your-publishable-or-anon-key') && value.length >= 20;

export const isSupabaseConfigured: boolean =
  isValidHttpUrl(rawUrl) && isValidKey(rawAnonKey);

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'setsunan-w27-auth',
      },
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    })
  : null;

let ephemeralGuestVoterId: string | null = null;

/**
 * Returns an in-memory fallback voter ID when offline/unconfigured without writing
 * any global key to localStorage. Live Supabase w27_cohort_votes writes always use user.id.
 */
export function getOrCreateGuestVoterId(): string {
  if (ephemeralGuestVoterId) return ephemeralGuestVoterId;
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  ephemeralGuestVoterId = `guest_${randomPart}`;
  return ephemeralGuestVoterId;
}
