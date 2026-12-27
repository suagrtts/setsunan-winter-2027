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

const GUEST_VOTER_STORAGE_KEY = 'w27_guest_voter_id';

/**
 * Returns a stable guest voter ID prefixed with `guest_` (matching w27_cohort_votes RLS)
 * so unauthenticated CIT-U students can participate live in the Jan 24 cohort poll.
 */
export function getOrCreateGuestVoterId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_VOTER_STORAGE_KEY);
    if (existing && existing.startsWith('guest_') && existing.length >= 14) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `guest_${randomPart}`;
    window.localStorage.setItem(GUEST_VOTER_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `guest_${Date.now().toString(36)}fallback`;
  }
}
