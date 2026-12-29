export const VAULT_HYDRATED_EVENT = 'kansai27:vault-hydrated';

export type PersonalStorageSlice =
  | 'profile'
  | 'checklist'
  | 'packing'
  | 'packing_bag_map'
  | 'expenses'
  | 'fx_rate'
  | 'fx_manual'
  | 'include_usj'
  | 'day_notes'
  | 'poll_votes'
  | 'local_cohort_messages'
  | 'journal_entries'
  | 'group_splits_local'
  | 'checkins_local'
  | 'icoca_balance'
  | 'budget_overrides'
  | 'visited_spots'
  | 'daypack'
  | 'tax_free_basket'
  | 'custom_roster'
  | 'presentation_script'
  | 'signage_checkpoints'
  | 'sm2_cards'
  | 'study_streak'
  | 'reflection_report';

export type SessionStorageSlice = 'assistant_chat';

export interface LocalStorageIsolationAudit {
  ownKeyCount: number;
  legacyGlobalLeaks: string[];
  otherUserNamespaces: string[];
  sessionLeaks: string[];
  isClean: boolean;
}

export const CLOUD_SYNCED_VAULT_SLICES: readonly PersonalStorageSlice[] = [
  'icoca_balance',
  'budget_overrides',
  'visited_spots',
  'daypack',
  'tax_free_basket',
  'custom_roster',
  'presentation_script',
  'signage_checkpoints',
  'sm2_cards',
  'study_streak',
  'reflection_report',
  'journal_entries',
  'fx_rate',
  'include_usj',
] as const;

const CLOUD_SYNCED_SLICE_SET = new Set<PersonalStorageSlice>(CLOUD_SYNCED_VAULT_SLICES);

const USER_LOCAL_PREFIX = 'kansai27:u:';
const USER_SESSION_PREFIX = 'kansai27:s:';

/**
 * Legacy global un-namespaced localStorage keys mapped to their strict per-user slice.
 * Every one of these is purged immediately on migration/cleanup so 0 global personal keys remain.
 */
const LEGACY_LOCAL_KEY_MAP: Readonly<Record<string, PersonalStorageSlice>> = {
  kansai27_profile: 'profile',
  kansai27_checklist: 'checklist',
  kansai27_packing: 'packing',
  kansai27_packing_bag_map: 'packing_bag_map',
  kansai27_expenses: 'expenses',
  kansai27_fx_rate: 'fx_rate',
  kansai27_fx_manual: 'fx_manual',
  kansai27_include_usj: 'include_usj',
  kansai27_day_notes: 'day_notes',
  kansai27_poll_votes: 'poll_votes',
  kansai27_local_cohort_messages: 'local_cohort_messages',
  w27_visited_spots_v1: 'visited_spots',
  w27_icoca_balance_v1: 'icoca_balance',
  w27_budget_overrides_v1: 'budget_overrides',
  kansai27_budget_overrides: 'budget_overrides',
  w27_daypack_v1: 'daypack',
  w27_field_trip_daypack_v1: 'daypack',
  w27_custom_roster_v1: 'custom_roster',
  w27_splitwise_roster_v1: 'custom_roster',
  w27_tax_free_basket_v1: 'tax_free_basket',
  w27_presentation_script_v1: 'presentation_script',
  w27_signage_checkpoints_v1: 'signage_checkpoints',
  w27_checkpoint_step_v1: 'signage_checkpoints',
  w27_sm2_cards_v1: 'sm2_cards',
  w27_study_streak_v1: 'study_streak',
};

const LEGACY_LOCAL_PURGE_ONLY_KEYS: readonly string[] = ['w27_guest_voter_id'];

const LEGACY_PER_USER_LOCAL_PREFIXES: ReadonlyArray<{
  prefix: string;
  slice: PersonalStorageSlice;
}> = [
  { prefix: 'w27_journal_entries_', slice: 'journal_entries' },
  { prefix: 'w27_reflection_report_', slice: 'reflection_report' },
  { prefix: 'w27_group_splits_local_v1_', slice: 'group_splits_local' },
  { prefix: 'w27_checkins_local_v1_', slice: 'checkins_local' },
];

const LEGACY_SESSION_KEY_MAP: Readonly<Record<string, SessionStorageSlice>> = {
  kansai27_assistant_chat_v1: 'assistant_chat',
};

type PrivateSliceWriteListener = (userId: string, slice: PersonalStorageSlice) => void;
const privateSliceWriteListeners = new Set<PrivateSliceWriteListener>();

function normalizeUid(userId: string | null | undefined): string | null {
  if (typeof userId !== 'string') return null;
  const trimmed = userId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getLocalKey(userId: string, slice: PersonalStorageSlice): string {
  return `${USER_LOCAL_PREFIX}${userId}:${slice}`;
}

function getSessionKey(userId: string, slice: SessionStorageSlice): string {
  return `${USER_SESSION_PREFIX}${userId}:${slice}`;
}

function parseNamespacedKey(
  key: string,
  prefix: string
): { userId: string; slice: string } | null {
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  const colonIdx = rest.lastIndexOf(':');
  if (colonIdx <= 0 || colonIdx >= rest.length - 1) return null;
  return {
    userId: rest.slice(0, colonIdx),
    slice: rest.slice(colonIdx + 1),
  };
}

function getAllStorageKeys(storage: Storage | null): string[] {
  if (!storage) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (typeof k === 'string') keys.push(k);
    }
  } catch {
    // Ignore restricted storage access
  }
  return keys;
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function safeSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function parseLegacyValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    // Some legacy keys (e.g. reflection_report, icoca_balance, presentation_script) stored plain strings
    return raw;
  }
}

function notifyPrivateSliceWrite(userId: string, slice: PersonalStorageSlice): void {
  if (!CLOUD_SYNCED_SLICE_SET.has(slice)) return;
  for (const listener of privateSliceWriteListeners) {
    try {
      listener(userId, slice);
    } catch {
      // Never allow listener errors to disrupt storage writes
    }
  }
}

export function readUserJson<T>(
  userId: string | null | undefined,
  slice: PersonalStorageSlice,
  fallback: T
): T {
  const uid = normalizeUid(userId);
  if (!uid) return fallback;
  const storage = safeLocalStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(getLocalKey(uid, slice));
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeUserJson(
  userId: string | null | undefined,
  slice: PersonalStorageSlice,
  value: unknown
): void {
  const uid = normalizeUid(userId);
  if (!uid) return;
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(getLocalKey(uid, slice), JSON.stringify(value));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
  notifyPrivateSliceWrite(uid, slice);
}

/**
 * Writes a per-user slice directly to the isolated localStorage namespace without
 * firing cloud-vault debounced write notifications (used during cloud hydration & import).
 */
export function writeUserJsonSilent(
  userId: string | null | undefined,
  slice: PersonalStorageSlice,
  value: unknown
): void {
  const uid = normalizeUid(userId);
  if (!uid) return;
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(getLocalKey(uid, slice), JSON.stringify(value));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function removeUserKey(
  userId: string | null | undefined,
  slice: PersonalStorageSlice
): void {
  const uid = normalizeUid(userId);
  if (!uid) return;
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    storage.removeItem(getLocalKey(uid, slice));
  } catch {
    // Ignore restricted storage errors
  }
  notifyPrivateSliceWrite(uid, slice);
}

export function readUserSessionJson<T>(
  userId: string | null | undefined,
  slice: SessionStorageSlice,
  fallback: T
): T {
  const uid = normalizeUid(userId);
  if (!uid) return fallback;
  const storage = safeSessionStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(getSessionKey(uid, slice));
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeUserSessionJson(
  userId: string | null | undefined,
  slice: SessionStorageSlice,
  value: unknown
): void {
  const uid = normalizeUid(userId);
  if (!uid) return;
  const storage = safeSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(getSessionKey(uid, slice), JSON.stringify(value));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function removeUserSessionKey(
  userId: string | null | undefined,
  slice: SessionStorageSlice
): void {
  const uid = normalizeUid(userId);
  if (!uid) return;
  const storage = safeSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(getSessionKey(uid, slice));
  } catch {
    // Ignore restricted storage errors
  }
}

export function subscribeVaultHydrated(handler: (userId: string | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<string | null>).detail;
    handler(typeof detail === 'string' && detail.trim() ? detail : null);
  };
  window.addEventListener(VAULT_HYDRATED_EVENT, listener);
  return () => {
    window.removeEventListener(VAULT_HYDRATED_EVENT, listener);
  };
}

export function emitVaultHydrated(userId: string | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<string | null>(VAULT_HYDRATED_EVENT, {
      detail: normalizeUid(userId),
    })
  );
}

export function subscribePrivateSliceWrite(handler: PrivateSliceWriteListener): () => void {
  privateSliceWriteListeners.add(handler);
  return () => {
    privateSliceWriteListeners.delete(handler);
  };
}

function hasOtherUserNamespaces(currentUid: string): boolean {
  const local = safeLocalStorage();
  const session = safeSessionStorage();

  for (const key of getAllStorageKeys(local)) {
    const parsed = parseNamespacedKey(key, USER_LOCAL_PREFIX);
    if (parsed && parsed.userId !== currentUid) return true;
    for (const legacy of LEGACY_PER_USER_LOCAL_PREFIXES) {
      if (key.startsWith(legacy.prefix)) {
        const owner = key.slice(legacy.prefix.length);
        if (owner && owner !== currentUid) return true;
      }
    }
  }

  for (const key of getAllStorageKeys(session)) {
    const parsed = parseNamespacedKey(key, USER_SESSION_PREFIX);
    if (parsed && parsed.userId !== currentUid) return true;
  }

  return false;
}

export function migrateLegacyStorageForUser(
  userId: string
): { migratedKeys: string[]; purgedKeys: string[] } {
  const uid = normalizeUid(userId);
  if (!uid) return { migratedKeys: [], purgedKeys: [] };

  const local = safeLocalStorage();
  const session = safeSessionStorage();
  const migratedKeys: string[] = [];
  const purgedKeys: string[] = [];

  const allowGlobalMigration = !hasOtherUserNamespaces(uid);

  if (local) {
    // 1. Migrate or purge un-namespaced legacy global localStorage keys
    for (const [legacyKey, slice] of Object.entries(LEGACY_LOCAL_KEY_MAP)) {
      try {
        const raw = local.getItem(legacyKey);
        if (raw !== null) {
          if (allowGlobalMigration) {
            const targetKey = getLocalKey(uid, slice);
            if (local.getItem(targetKey) === null) {
              const parsed = parseLegacyValue(raw);
              local.setItem(targetKey, JSON.stringify(parsed));
              migratedKeys.push(legacyKey);
            }
          }
          local.removeItem(legacyKey);
          purgedKeys.push(legacyKey);
        }
      } catch {
        // Ignore storage errors
      }
    }

    // 2. Always purge non-personal legacy keys that shouldn't linger
    for (const key of LEGACY_LOCAL_PURGE_ONLY_KEYS) {
      try {
        if (local.getItem(key) !== null) {
          local.removeItem(key);
          purgedKeys.push(key);
        }
      } catch {
        // Ignore storage errors
      }
    }

    // 3. Migrate this user's own legacy per-user keys (and purge them after copying)
    for (const { prefix, slice } of LEGACY_PER_USER_LOCAL_PREFIXES) {
      const legacyKey = `${prefix}${uid}`;
      try {
        const raw = local.getItem(legacyKey);
        if (raw !== null) {
          const targetKey = getLocalKey(uid, slice);
          if (local.getItem(targetKey) === null) {
            const parsed = parseLegacyValue(raw);
            local.setItem(targetKey, JSON.stringify(parsed));
            migratedKeys.push(legacyKey);
          }
          local.removeItem(legacyKey);
          purgedKeys.push(legacyKey);
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  if (session) {
    // 4. Migrate or purge legacy sessionStorage keys
    for (const [legacyKey, slice] of Object.entries(LEGACY_SESSION_KEY_MAP)) {
      try {
        const raw = session.getItem(legacyKey);
        if (raw !== null) {
          if (allowGlobalMigration) {
            const targetKey = getSessionKey(uid, slice);
            if (session.getItem(targetKey) === null) {
              const parsed = parseLegacyValue(raw);
              session.setItem(targetKey, JSON.stringify(parsed));
              migratedKeys.push(legacyKey);
            }
          }
          session.removeItem(legacyKey);
          purgedKeys.push(legacyKey);
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  return { migratedKeys, purgedKeys };
}

export function purgeUserLocalData(userId: string): number {
  const uid = normalizeUid(userId);
  const local = safeLocalStorage();
  const session = safeSessionStorage();
  let removed = 0;

  if (local) {
    const keys = getAllStorageKeys(local);
    for (const key of keys) {
      const isOwnNamespace = Boolean(uid && key.startsWith(`${USER_LOCAL_PREFIX}${uid}:`));
      const isLegacyGlobal =
        Object.prototype.hasOwnProperty.call(LEGACY_LOCAL_KEY_MAP, key) ||
        LEGACY_LOCAL_PURGE_ONLY_KEYS.includes(key);
      const isOwnLegacyPerUser = Boolean(
        uid && LEGACY_PER_USER_LOCAL_PREFIXES.some(({ prefix }) => key === `${prefix}${uid}`)
      );

      if (isOwnNamespace || isLegacyGlobal || isOwnLegacyPerUser) {
        try {
          local.removeItem(key);
          removed += 1;
        } catch {
          // ignore
        }
      }
    }
  }

  if (session) {
    const keys = getAllStorageKeys(session);
    for (const key of keys) {
      const isOwnNamespace = Boolean(uid && key.startsWith(`${USER_SESSION_PREFIX}${uid}:`));
      const isLegacyGlobal = Object.prototype.hasOwnProperty.call(LEGACY_SESSION_KEY_MAP, key);
      if (isOwnNamespace || isLegacyGlobal) {
        try {
          session.removeItem(key);
          removed += 1;
        } catch {
          // ignore
        }
      }
    }
  }

  return removed;
}

export function purgeAllPersonalDeviceData(): number {
  const local = safeLocalStorage();
  const session = safeSessionStorage();
  let removed = 0;

  if (local) {
    const keys = getAllStorageKeys(local);
    for (const key of keys) {
      // Strictly preserve theme, Supabase auth session, and public weather/FX caches
      const isPersonalNamespaced = key.startsWith(USER_LOCAL_PREFIX);
      const isLegacyGlobal =
        Object.prototype.hasOwnProperty.call(LEGACY_LOCAL_KEY_MAP, key) ||
        LEGACY_LOCAL_PURGE_ONLY_KEYS.includes(key);
      const isLegacyPerUser = LEGACY_PER_USER_LOCAL_PREFIXES.some(({ prefix }) =>
        key.startsWith(prefix)
      );

      if (isPersonalNamespaced || isLegacyGlobal || isLegacyPerUser) {
        try {
          local.removeItem(key);
          removed += 1;
        } catch {
          // ignore
        }
      }
    }
  }

  if (session) {
    const keys = getAllStorageKeys(session);
    for (const key of keys) {
      const isPersonalNamespaced = key.startsWith(USER_SESSION_PREFIX);
      const isLegacyGlobal = Object.prototype.hasOwnProperty.call(LEGACY_SESSION_KEY_MAP, key);
      if (isPersonalNamespaced || isLegacyGlobal) {
        try {
          session.removeItem(key);
          removed += 1;
        } catch {
          // ignore
        }
      }
    }
  }

  return removed;
}

export function collectUserVaultSnapshot(userId: string): Record<string, unknown> {
  const uid = normalizeUid(userId);
  if (!uid) return {};
  const local = safeLocalStorage();
  if (!local) return {};

  const snapshot: Record<string, unknown> = {};
  for (const slice of CLOUD_SYNCED_VAULT_SLICES) {
    try {
      const raw = local.getItem(getLocalKey(uid, slice));
      if (raw !== null) {
        snapshot[slice] = JSON.parse(raw);
      }
    } catch {
      // Skip malformed entry
    }
  }
  return snapshot;
}

export function applyUserVaultSnapshot(
  userId: string,
  snapshot: Record<string, unknown>
): void {
  const uid = normalizeUid(userId);
  if (!uid || !snapshot || typeof snapshot !== 'object') return;
  const local = safeLocalStorage();
  if (!local) return;

  for (const slice of CLOUD_SYNCED_VAULT_SLICES) {
    if (!Object.prototype.hasOwnProperty.call(snapshot, slice)) continue;
    const value = snapshot[slice];
    if (value === undefined) continue;
    try {
      // Write directly without firing privateSliceWriteListeners to avoid cloud echo loop
      local.setItem(getLocalKey(uid, slice), JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  }
}

export function auditLocalStorageIsolation(
  currentUserId: string | null
): LocalStorageIsolationAudit {
  const uid = normalizeUid(currentUserId);
  const local = safeLocalStorage();
  const session = safeSessionStorage();

  let ownKeyCount = 0;
  const legacyGlobalLeaks: string[] = [];
  const otherUserSet = new Set<string>();
  const sessionLeaks: string[] = [];

  for (const key of getAllStorageKeys(local)) {
    const parsed = parseNamespacedKey(key, USER_LOCAL_PREFIX);
    if (parsed) {
      if (uid && parsed.userId === uid) {
        ownKeyCount += 1;
      } else {
        otherUserSet.add(parsed.userId);
      }
      continue;
    }

    if (
      Object.prototype.hasOwnProperty.call(LEGACY_LOCAL_KEY_MAP, key) ||
      LEGACY_LOCAL_PURGE_ONLY_KEYS.includes(key)
    ) {
      legacyGlobalLeaks.push(key);
      continue;
    }

    for (const { prefix } of LEGACY_PER_USER_LOCAL_PREFIXES) {
      if (key.startsWith(prefix)) {
        legacyGlobalLeaks.push(key);
        const owner = key.slice(prefix.length);
        if (owner && owner !== uid) {
          otherUserSet.add(owner);
        }
        break;
      }
    }
  }

  for (const key of getAllStorageKeys(session)) {
    const parsed = parseNamespacedKey(key, USER_SESSION_PREFIX);
    if (parsed) {
      if (uid && parsed.userId === uid) {
        ownKeyCount += 1;
      } else {
        otherUserSet.add(parsed.userId);
        sessionLeaks.push(key);
      }
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(LEGACY_SESSION_KEY_MAP, key)) {
      sessionLeaks.push(key);
    }
  }

  const otherUserNamespaces = Array.from(otherUserSet).sort();
  const isClean =
    legacyGlobalLeaks.length === 0 &&
    otherUserNamespaces.length === 0 &&
    sessionLeaks.length === 0;

  return {
    ownKeyCount,
    legacyGlobalLeaks,
    otherUserNamespaces,
    sessionLeaks,
    isClean,
  };
}
