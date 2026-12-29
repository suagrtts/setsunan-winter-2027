import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import {
  DEFAULT_PACKING_ITEMS,
  PRE_DEPARTURE_CHECKLIST,
  PROGRAM_INFO,
  type DeadlineSeed,
  type PackingSeedItem,
} from '../data/tripData';
import {
  getOrCreateGuestVoterId,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import {
  fetchLiveJpyToPhp,
  fetchOsakaWeather,
  readCachedFx,
  readCachedWeather,
  type LiveWeatherData,
} from './liveData';
import type { GroupSplitItem } from './settleUp';
import {
  CLOUD_SYNCED_VAULT_SLICES,
  applyUserVaultSnapshot,
  auditLocalStorageIsolation,
  collectUserVaultSnapshot,
  emitVaultHydrated,
  migrateLegacyStorageForUser,
  purgeAllPersonalDeviceData,
  purgeUserLocalData,
  readUserJson,
  subscribePrivateSliceWrite,
  writeUserJson,
  writeUserJsonSilent,
  type LocalStorageIsolationAudit,
  type PersonalStorageSlice,
} from './userStorage';

export type { GroupSplitItem } from './settleUp';
export type { LocalStorageIsolationAudit } from './userStorage';
export type MultiplayerSyncMode = 'cloud' | 'local_preview';
export type PrivateVaultCloudMode = 'cloud' | 'local_only';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';
export type ThemeMode = 'light' | 'dark';
export type CohortTag = 'Flights' | 'Meetup' | 'Food' | 'Question' | 'General';
export type PollOptionKey = 'usj' | 'nara' | 'west-kyoto';
export type AssistantIntent =
  | 'default'
  | 'receipt'
  | 'interpret_jp'
  | 'appliance'
  | 'trash'
  | 'food_label'
  | 'meds'
  | 'train_sign';

export const JAN24_POLL_KEY = 'sun_jan24_free_day';
export const FOCUS_SECTION_EVENT = 'kansai27:focus-section';

const THEME_STORAGE_KEY = 'kansai27_theme';
const AUTH_STORAGE_KEY = 'setsunan-w27-auth';
const PENDING_GROUP_CODE_KEY = 'kansai27_pending_group_code';

export function dispatchFocusSection(sectionId: string): void {
  if (typeof window === 'undefined' || !sectionId) return;
  window.dispatchEvent(new CustomEvent<string>(FOCUS_SECTION_EVENT, { detail: sectionId }));
}

export interface ChecklistStateItem extends DeadlineSeed {
  isDone: boolean;
  notes: string;
}

export interface PackingItem {
  id: string;
  title: string;
  category: PackingSeedItem['category'];
  weightG: number;
  bag: PackingSeedItem['bag'];
  isPacked: boolean;
  isEssential: boolean;
  note?: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  category:
    | 'Program & Docs'
    | 'Flights & Insurance'
    | 'Transit'
    | 'Food & Meals'
    | 'Connectivity'
    | 'Sightseeing & Shopping';
  amountJpy: number;
  fxRate: number;
  spentDate: string;
  paymentMethod: 'Cash' | 'ICOCA' | 'Card' | 'GCash / GoTyme';
  notes: string;
  createdAt: string;
}

export interface DayNoteItem {
  id: string;
  tripDay: string;
  title: string;
  timeSlot: string;
  location: string;
  notes: string;
  createdAt: string;
}

export interface JournalEntry {
  dateIso: string;
  dayNumber: number;
  text: string;
  updatedAt: string;
  viaVoice?: boolean;
}

export interface PollVoteItem {
  id: string;
  pollKey: string;
  optionKey: PollOptionKey;
  voterId: string;
  voterName: string;
  createdAt: string;
}

export interface CohortMessageItem {
  id: string;
  authorId: string | null;
  authorName: string;
  tag: CohortTag;
  body: string;
  flightInfo: string;
  createdAt: string;
  isLocalOnly?: boolean;
}

export interface ProfileState {
  displayName: string;
  university: string;
  avatarColor: string;
  arrivalFlight: string;
  arrivalTime: string;
  departureFlight: string;
  departureTime: string;
}

export interface NewPackingInput {
  title: string;
  category: PackingItem['category'];
  weightG: number;
  bag: PackingItem['bag'];
  isEssential?: boolean;
  note?: string;
}

export interface NewExpenseInput {
  title: string;
  category: ExpenseItem['category'];
  amountJpy: number;
  fxRate?: number;
  spentDate: string;
  paymentMethod: ExpenseItem['paymentMethod'];
  notes?: string;
}

export interface NewDayNoteInput {
  tripDay: string;
  title: string;
  timeSlot?: string;
  location?: string;
  notes?: string;
}

export interface NewCohortMessageInput {
  authorName: string;
  tag: CohortTag;
  body: string;
  flightInfo?: string;
}

export interface NewGroupSplitInput {
  title: string;
  paidByName: string;
  amountJpy: number;
  participants: string[];
  spentDate?: string;
  notes?: string;
}

export interface GroupCheckInItem {
  userId: string;
  displayName: string;
  nodeId: string;
  note: string;
  openToJoin: boolean;
  expiresAt: string;
  updatedAt: string;
  isLocalOnly?: boolean;
}

export interface SetCheckInInput {
  nodeId: string;
  note?: string;
  openToJoin?: boolean;
  expiresAt?: string;
  durationMinutes?: number;
  displayName?: string;
}

export interface PrivacyAuditReport {
  checkedAt: string;
  authenticated: boolean;
  isGroupMember: boolean;
  userId: string | null;
  userEmail: string | null;
  migration004Active: boolean;
  databaseIsolationOk: boolean;
  foreignRowsVisibleTotal: number;
  foreignRowsVisible: {
    profiles: number;
    checklist: number;
    packing: number;
    expenses: number;
    day_notes: number;
    private_state: number;
    memberships: number;
  };
  ownRowCounts: {
    profile: number;
    checklist: number;
    packing: number;
    expenses: number;
    day_notes: number;
    private_state: number;
    active_checkin: number;
  };
  deviceStorage: LocalStorageIsolationAudit;
  privateVaultCloudMode: PrivateVaultCloudMode;
}

type LooseRpcResult<T = unknown> = {
  data: T | null;
  error: { code?: string; message?: string; details?: string; status?: number } | null;
  status?: number;
};

interface LooseSupabaseClient {
  rpc: (fn: string, params?: Record<string, unknown>) => PromiseLike<LooseRpcResult>;
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => PromiseLike<LooseRpcResult<Record<string, unknown>>>;
      };
    };
    upsert: (
      row: Record<string, unknown>,
      opts?: { onConflict?: string }
    ) => PromiseLike<LooseRpcResult>;
    delete: () => {
      eq: (col: string, val: string) => PromiseLike<LooseRpcResult>;
    };
  };
}

function asLooseClient(): LooseSupabaseClient | null {
  return supabase as unknown as LooseSupabaseClient | null;
}

function isMissingTableError(
  error: { code?: string; message?: string; details?: string; status?: number } | null | undefined,
  httpStatus?: number
): boolean {
  if (!error && httpStatus !== 404) return false;
  const code = (error?.code ?? '').toUpperCase();
  const msg = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();
  return (
    httpStatus === 404 ||
    error?.status === 404 ||
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function isMissingRpcError(
  error: { code?: string; message?: string; details?: string; status?: number } | null | undefined,
  httpStatus?: number
): boolean {
  if (!error && httpStatus !== 404) return false;
  const code = (error?.code ?? '').toUpperCase();
  const msg = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();
  return (
    httpStatus === 404 ||
    error?.status === 404 ||
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('function') && msg.includes('does not exist')
  );
}

function clampAmountJpy(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(10_000_000, Math.round(num * 100) / 100);
}

function clampFxRate(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0.05 || num > 5) return PROGRAM_INFO.defaultFxRate;
  return Number(num.toFixed(4));
}

function clampWeightG(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(50_000, Math.round(num));
}

function dedupeNames(names: string[], fallbackName: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  if (out.length === 0) {
    out.push(fallbackName.trim().slice(0, 60) || 'Student');
  }
  return out;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function inferBagFromSeed(
  title: string,
  category: string,
  bagMap: Record<string, PackingItem['bag']>
): PackingItem['bag'] {
  if (bagMap[title]) return bagMap[title];
  const seed = DEFAULT_PACKING_ITEMS.find((item) => item.title === title);
  if (seed) return seed.bag;
  if (category === 'Documents' || category === 'Tech & Power') return 'carry-on';
  return 'check-in';
}

function normalizePackingCategory(raw: string): PackingItem['category'] {
  const allowed: PackingItem['category'][] = [
    'Documents',
    'Winter Layering',
    'Tech & Power',
    'Toiletries & Meds',
    'Extras',
  ];
  return allowed.includes(raw as PackingItem['category'])
    ? (raw as PackingItem['category'])
    : 'Extras';
}

function normalizeExpenseCategory(raw: string): ExpenseItem['category'] {
  const allowed: ExpenseItem['category'][] = [
    'Program & Docs',
    'Flights & Insurance',
    'Transit',
    'Food & Meals',
    'Connectivity',
    'Sightseeing & Shopping',
  ];
  return allowed.includes(raw as ExpenseItem['category'])
    ? (raw as ExpenseItem['category'])
    : 'Food & Meals';
}

function normalizePaymentMethod(raw: string): ExpenseItem['paymentMethod'] {
  const allowed: ExpenseItem['paymentMethod'][] = [
    'Cash',
    'ICOCA',
    'Card',
    'GCash / GoTyme',
  ];
  return allowed.includes(raw as ExpenseItem['paymentMethod'])
    ? (raw as ExpenseItem['paymentMethod'])
    : 'Cash';
}

function normalizeCohortTag(raw: string): CohortTag {
  const allowed: CohortTag[] = ['Flights', 'Meetup', 'Food', 'Question', 'General'];
  return allowed.includes(raw as CohortTag) ? (raw as CohortTag) : 'General';
}

const DEFAULT_PROFILE: ProfileState = {
  displayName: 'CIT-U Student',
  university: 'CIT-U',
  avatarColor: '#141413',
  arrivalFlight: '',
  arrivalTime: '15:30',
  departureFlight: '',
  departureTime: '16:45',
};

function buildDefaultProfileForUser(u: User | null): ProfileState {
  if (!u) return { ...DEFAULT_PROFILE };
  const metaName =
    typeof u.user_metadata?.display_name === 'string'
      ? u.user_metadata.display_name.trim()
      : '';
  const emailName = u.email?.split('@')[0]?.trim() ?? '';
  const metaUni =
    typeof u.user_metadata?.university === 'string'
      ? u.user_metadata.university.trim()
      : '';
  return {
    ...DEFAULT_PROFILE,
    displayName: (metaName || emailName || 'CIT-U Student').slice(0, 80),
    university: (metaUni || 'CIT-U').slice(0, 80),
  };
}

function makeSeedChecklist(): ChecklistStateItem[] {
  return PRE_DEPARTURE_CHECKLIST.map((item) => ({
    ...item,
    isDone: false,
    notes: '',
  }));
}

function makeSeedPacking(): PackingItem[] {
  return DEFAULT_PACKING_ITEMS.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    weightG: item.weightG,
    bag: item.bag,
    isPacked: false,
    isEssential: item.isEssential,
    note: item.note,
  }));
}

function serializeChecklistCompact(
  items: ChecklistStateItem[]
): Record<string, { isDone: boolean; notes: string }> {
  const compact: Record<string, { isDone: boolean; notes: string }> = {};
  for (const item of items) {
    compact[item.itemKey] = { isDone: Boolean(item.isDone), notes: item.notes ?? '' };
  }
  return compact;
}

function serializePackingBagMap(items: PackingItem[]): Record<string, PackingItem['bag']> {
  const bagMap: Record<string, PackingItem['bag']> = {};
  for (const item of items) {
    bagMap[item.title] = item.bag;
  }
  return bagMap;
}

function writePrivateCacheDirect(
  userId: string,
  slice: PersonalStorageSlice,
  value: unknown
): void {
  writeUserJsonSilent(userId, slice, value);
}

function getUtf8ByteLength(text: string): number {
  try {
    return new TextEncoder().encode(text).length;
  } catch {
    return text.length * 2;
  }
}

const STARTER_COHORT_MESSAGES: CohortMessageItem[] = [
  {
    id: 'starter-flights',
    authorId: null,
    authorName: 'Trip Notice',
    tag: 'Flights',
    body: 'Post your CEB → KIX arrival time here once booked so classmates landing around the same time can ride the airport train to Noe together.',
    flightInfo: 'Jan 17 · CEB → KIX',
    createdAt: '2026-12-28T00:00:00Z',
    isLocalOnly: true,
  },
  {
    id: 'starter-poll',
    authorId: null,
    authorName: 'Trip Notice',
    tag: 'Meetup',
    body: 'Vote in the Jan 24 Group Poll inside the Schedule tab (USJ, Nara + Shinsekai, or West Kyoto). If USJ wins, book passes early.',
    flightInfo: 'Sun Jan 24 Free Day',
    createdAt: '2026-12-28T00:05:00Z',
    isLocalOnly: true,
  },
];

interface TripStoreValue {
  // Auth & Cloud Sync
  user: User | null;
  authLoading: boolean;
  profile: ProfileState;
  syncStatus: SyncStatus;
  isCloudEnabled: boolean;
  authModalOpen: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithPassword: (
    email: string,
    password: string,
    displayName: string,
    inviteCode?: string
  ) => Promise<{ error: string | null; needsConfirmation?: boolean }>;
  signInWithMagicLink: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<ProfileState>) => Promise<void>;

  // Theme
  theme: ThemeMode;
  toggleTheme: () => void;

  // Checklist
  checklist: ChecklistStateItem[];
  toggleChecklistItem: (itemKey: string) => void;
  setChecklistItemDone: (itemKey: string, isDone: boolean) => void;
  updateChecklistNote: (itemKey: string, note: string) => void;

  // Packing
  packingItems: PackingItem[];
  togglePackingItem: (id: string) => void;
  togglePackingEssential: (id: string) => void;
  addPackingItem: (input: NewPackingInput) => string;
  deletePackingItem: (id: string) => void;
  resetPackingItems: () => void;

  // Budget & Expenses
  expenses: ExpenseItem[];
  fxRate: number;
  setFxRate: (rate: number) => void;
  liveFxRate: number | null;
  liveFxUpdatedAt: string | null;
  liveFxLoading: boolean;
  refreshLiveFx: (applyImmediately?: boolean) => Promise<void>;
  includeUsj: boolean;
  setIncludeUsj: (include: boolean) => void;
  addExpense: (input: NewExpenseInput) => string;
  deleteExpense: (id: string) => void;

  // Live Weather, Offline & App Utilities
  liveWeather: LiveWeatherData | null;
  refreshLiveWeather: () => Promise<void>;
  isOffline: boolean;
  activeDayId: string | null;
  setActiveDayId: (dateIso: string | null) => void;
  commandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  printSheetOpen: boolean;
  openPrintSheet: () => void;
  closePrintSheet: () => void;
  flywireDrawerOpen: boolean;
  openFlywireDrawer: () => void;
  closeFlywireDrawer: () => void;
  assistantOpen: boolean;
  assistantPrefill: string | null;
  assistantIntent: AssistantIntent | null;
  openAssistant: (prefillPrompt?: string, intent?: AssistantIntent) => void;
  closeAssistant: () => void;
  clearAssistantPrefill: () => void;
  clearAssistantIntent: () => void;
  simulatedOsakaDay: string | null;
  setSimulatedOsakaDay: (dateIso: string | null) => void;
  getMeHomeOpen: boolean;
  openGetMeHome: () => void;
  closeGetMeHome: () => void;
  checkpointDeckOpen: boolean;
  openCheckpointDeck: () => void;
  closeCheckpointDeck: () => void;
  reportModalOpen: boolean;
  openReportModal: () => void;
  closeReportModal: () => void;
  presentationCoachOpen: boolean;
  openPresentationCoach: () => void;
  closePresentationCoach: () => void;

  // Nightly Voice Journal
  journalEntries: JournalEntry[];
  saveJournalEntry: (entry: Omit<JournalEntry, 'updatedAt'>) => void;
  deleteJournalEntry: (dateIso: string) => void;

  // Day Notes
  dayNotes: DayNoteItem[];
  addDayNote: (input: NewDayNoteInput) => string;
  deleteDayNote: (id: string) => void;

  // Sunday Jan 24 Cohort Poll
  pollVotes: PollVoteItem[];
  myVoteOption: PollOptionKey | null;
  voterId: string;
  pollLoading: boolean;
  castPollVote: (optionKey: PollOptionKey, voterName?: string) => Promise<void>;

  // Cohort Hub Messages
  cohortMessages: CohortMessageItem[];
  cohortLoading: boolean;
  postCohortMessage: (
    input: NewCohortMessageInput
  ) => Promise<{ mode: 'cloud' | 'local'; id?: string; error?: string }>;
  deleteCohortMessage: (id: string) => Promise<void>;

  // Pack C: 12-Student Shared Group Splits (Trip Splitwise)
  groupSplits: GroupSplitItem[];
  groupSplitsSyncMode: MultiplayerSyncMode;
  addGroupSplit: (input: NewGroupSplitInput) => string;
  toggleGroupSplitSettled: (id: string) => void;
  deleteGroupSplit: (id: string) => void;

  // Pack C: Live "Where's the Group?" Map Check-In Beacons
  groupCheckins: GroupCheckInItem[];
  myCheckin: GroupCheckInItem | null;
  checkinsSyncMode: MultiplayerSyncMode;
  setMyCheckin: (input: SetCheckInInput) => Promise<void>;
  clearMyCheckin: () => Promise<void>;

  // Singularity Privacy Vault & Data Integrity APIs
  privateVaultCloudMode: PrivateVaultCloudMode;
  runPrivacyIntegrityAudit: () => Promise<PrivacyAuditReport>;
  exportMyPersonalData: () => { filename: string; recordCount: number };
  importMyPersonalData: (
    rawJson: string
  ) => Promise<{ ok: boolean; summary: string; error?: string }>;
  wipeLocalDeviceCache: () => { removedKeys: number };
  wipeMyCloudPersonalData: () => Promise<{ ok: boolean; error?: string }>;
}

const TripStoreContext = createContext<TripStoreValue | null>(null);

export function TripStoreProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch {
      // ignore
    }
    return 'light';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // ZERO global personal hydration at boot — clean empty defaults until user signs in
  const [profile, setProfile] = useState<ProfileState>(() => ({ ...DEFAULT_PROFILE }));
  const [checklist, setChecklist] = useState<ChecklistStateItem[]>(() => makeSeedChecklist());
  const [packingItems, setPackingItems] = useState<PackingItem[]>(() => makeSeedPacking());
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [fxRate, setFxRateState] = useState<number>(PROGRAM_INFO.defaultFxRate);
  const [liveFxRate, setLiveFxRate] = useState<number | null>(() => readCachedFx()?.rate ?? null);
  const [liveFxUpdatedAt, setLiveFxUpdatedAt] = useState<string | null>(
    () => readCachedFx()?.fetchedAt ?? null
  );
  const [liveFxLoading, setLiveFxLoading] = useState(false);

  const [liveWeather, setLiveWeather] = useState<LiveWeatherData | null>(() => readCachedWeather());
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [activeDayId, setActiveDayId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);
  const [flywireDrawerOpen, setFlywireDrawerOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantPrefill, setAssistantPrefill] = useState<string | null>(null);
  const [assistantIntent, setAssistantIntent] = useState<AssistantIntent | null>(null);
  const [simulatedOsakaDay, setSimulatedOsakaDay] = useState<string | null>(null);
  const [getMeHomeOpen, setGetMeHomeOpen] = useState(false);
  const [checkpointDeckOpen, setCheckpointDeckOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [presentationCoachOpen, setPresentationCoachOpen] = useState(false);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);

  const [includeUsj, setIncludeUsjState] = useState<boolean>(false);
  const [dayNotes, setDayNotes] = useState<DayNoteItem[]>([]);

  const [pollVotes, setPollVotes] = useState<PollVoteItem[]>([]);
  const [pollLoading, setPollLoading] = useState(false);

  const [cloudCohortMessages, setCloudCohortMessages] = useState<CohortMessageItem[]>([]);
  const [localCohortMessages, setLocalCohortMessages] = useState<CohortMessageItem[]>([]);
  const [cohortLoading, setCohortLoading] = useState(false);

  // Pack C Multiplayer state (12-Student Group Splits & Live Check-In Beacons)
  const [groupSplits, setGroupSplits] = useState<GroupSplitItem[]>([]);
  const [groupSplitsSyncMode, setGroupSplitsSyncMode] = useState<MultiplayerSyncMode>(() =>
    isSupabaseConfigured ? 'cloud' : 'local_preview'
  );
  const groupSplitsSyncModeRef = useRef<MultiplayerSyncMode>(groupSplitsSyncMode);
  groupSplitsSyncModeRef.current = groupSplitsSyncMode;

  const [rawGroupCheckins, setRawGroupCheckins] = useState<GroupCheckInItem[]>([]);
  const [checkinsSyncMode, setCheckinsSyncMode] = useState<MultiplayerSyncMode>(() =>
    isSupabaseConfigured ? 'cloud' : 'local_preview'
  );
  const checkinsSyncModeRef = useRef<MultiplayerSyncMode>(checkinsSyncMode);
  checkinsSyncModeRef.current = checkinsSyncMode;
  const [checkinNowMs, setCheckinNowMs] = useState<number>(() => Date.now());

  // Singularity Private Cloud Vault Mode (004 migration w27_user_private_state)
  const [privateVaultCloudMode, setPrivateVaultCloudMode] =
    useState<PrivateVaultCloudMode>('local_only');
  const privateVaultCloudModeRef = useRef<PrivateVaultCloudMode>(privateVaultCloudMode);
  privateVaultCloudModeRef.current = privateVaultCloudMode;

  const guestVoterIdRef = useRef<string>(getOrCreateGuestVoterId());
  const activeVoterId = user?.id ?? guestVoterIdRef.current;

  // Monotonic session epoch & active-user guards (zero cross-user async race leakage)
  const sessionEpochRef = useRef<number>(0);
  const activeUserIdRef = useRef<string | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);

  const isCurrentSession = useCallback((uid: string, epoch: number): boolean => {
    return activeUserIdRef.current === uid && sessionEpochRef.current === epoch;
  }, []);

  // Synchronous state mirrors
  const profileRef = useRef<ProfileState>(profile);
  profileRef.current = profile;
  const checklistRef = useRef<ChecklistStateItem[]>(checklist);
  checklistRef.current = checklist;
  const packingItemsRef = useRef<PackingItem[]>(packingItems);
  packingItemsRef.current = packingItems;
  const expensesRef = useRef<ExpenseItem[]>(expenses);
  expensesRef.current = expenses;
  const dayNotesRef = useRef<DayNoteItem[]>(dayNotes);
  dayNotesRef.current = dayNotes;
  const journalEntriesRef = useRef<JournalEntry[]>(journalEntries);
  journalEntriesRef.current = journalEntries;
  const fxRateRef = useRef<number>(fxRate);
  fxRateRef.current = fxRate;
  const includeUsjRef = useRef<boolean>(includeUsj);
  includeUsjRef.current = includeUsj;
  const groupSplitsRef = useRef<GroupSplitItem[]>(groupSplits);
  groupSplitsRef.current = groupSplits;
  const cloudCohortMessagesRef = useRef<CohortMessageItem[]>(cloudCohortMessages);
  cloudCohortMessagesRef.current = cloudCohortMessages;
  const localCohortMessagesRef = useRef<CohortMessageItem[]>(localCohortMessages);
  localCohortMessagesRef.current = localCohortMessages;

  // Ref-counted cloud write & sync tracker with 8s safety watchdog
  const pendingWritesRef = useRef(0);
  const hadWriteErrorRef = useRef(false);
  const syncWatchdogRef = useRef<number | null>(null);
  const vaultDebounceTimerRef = useRef<number | null>(null);

  const clearSyncWatchdog = useCallback(() => {
    if (syncWatchdogRef.current !== null) {
      window.clearTimeout(syncWatchdogRef.current);
      syncWatchdogRef.current = null;
    }
  }, []);

  const clearVaultDebounceTimer = useCallback(() => {
    if (vaultDebounceTimerRef.current !== null) {
      window.clearTimeout(vaultDebounceTimerRef.current);
      vaultDebounceTimerRef.current = null;
    }
  }, []);

  const resetCloudSyncTracker = useCallback(() => {
    pendingWritesRef.current = 0;
    hadWriteErrorRef.current = false;
    clearSyncWatchdog();
    clearVaultDebounceTimer();
  }, [clearSyncWatchdog, clearVaultDebounceTimer]);

  useEffect(() => {
    return () => {
      clearSyncWatchdog();
      clearVaultDebounceTimer();
    };
  }, [clearSyncWatchdog, clearVaultDebounceTimer]);

  const runCloudWrite = useCallback(
    async (
      task: () => PromiseLike<{ error?: unknown } | null | undefined> | Promise<void>,
      guard?: { userId: string; epoch: number }
    ): Promise<void> => {
      if (guard && !isCurrentSession(guard.userId, guard.epoch)) return;

      const startEpoch = guard?.epoch ?? sessionEpochRef.current;
      pendingWritesRef.current += 1;
      setSyncStatus('syncing');

      clearSyncWatchdog();
      syncWatchdogRef.current = window.setTimeout(() => {
        if (pendingWritesRef.current > 0 && sessionEpochRef.current === startEpoch) {
          pendingWritesRef.current = 0;
          hadWriteErrorRef.current = false;
          setSyncStatus('error');
        }
        syncWatchdogRef.current = null;
      }, 8000);

      let failed = false;
      let timeoutId: number | null = null;
      try {
        const result = await Promise.race([
          Promise.resolve(task()),
          new Promise<{ error: Error }>((resolve) => {
            timeoutId = window.setTimeout(
              () => resolve({ error: new Error('Cloud sync timed out') }),
              8000
            );
          }),
        ]);
        if (result && typeof result === 'object' && 'error' in result && result.error) {
          failed = true;
        }
      } catch {
        failed = true;
      } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (sessionEpochRef.current !== startEpoch) {
          // Session changed or signed out while request was in flight — ignore stale status
          return;
        }
        if (failed) hadWriteErrorRef.current = true;
        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        if (pendingWritesRef.current === 0) {
          clearSyncWatchdog();
          const finalFailed = hadWriteErrorRef.current;
          hadWriteErrorRef.current = false;
          setSyncStatus(finalFailed ? 'error' : 'synced');
        }
      }
    },
    [clearSyncWatchdog, isCurrentSession]
  );

  // Push current user's private vault snapshot to w27_user_private_state (silent pre-004 fallback)
  const pushPrivateVaultSnapshot = useCallback(
    async (uid: string, epoch: number): Promise<void> => {
      const loose = asLooseClient();
      if (!isSupabaseConfigured || !loose) return;
      if (!isCurrentSession(uid, epoch)) return;
      if (privateVaultCloudModeRef.current !== 'cloud') return;

      const snapshot = collectUserVaultSnapshot(uid);
      const serialized = JSON.stringify(snapshot);
      if (getUtf8ByteLength(serialized) > 510_000) {
        // Stay safely beneath PostgreSQL 524,288-byte octet_length CHECK constraint
        return;
      }

      try {
        const res = await loose.from('w27_user_private_state').upsert(
          {
            user_id: uid,
            state_json: snapshot,
            state_version: 1,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
        if (!isCurrentSession(uid, epoch)) return;
        if (res.error && isMissingTableError(res.error, res.status)) {
          privateVaultCloudModeRef.current = 'local_only';
          setPrivateVaultCloudMode('local_only');
        }
      } catch {
        // Preserve local isolated namespace cleanly on network hiccup
      }
    },
    [isCurrentSession]
  );

  // Subscribe to any component writing a CLOUD_SYNCED_VAULT_SLICES key -> 1.2s debounced cloud sync
  useEffect(() => {
    return subscribePrivateSliceWrite((writeUid) => {
      if (!writeUid || writeUid !== activeUserIdRef.current) return;
      if (hydratedUserIdRef.current !== writeUid) return;
      if (privateVaultCloudModeRef.current !== 'cloud') return;

      const capturedEpoch = sessionEpochRef.current;
      clearVaultDebounceTimer();
      vaultDebounceTimerRef.current = window.setTimeout(() => {
        vaultDebounceTimerRef.current = null;
        void pushPrivateVaultSnapshot(writeUid, capturedEpoch);
      }, 1200);
    });
  }, [clearVaultDebounceTimer, pushPrivateVaultSnapshot]);

  // Apply theme class to document root (non-personal device preference)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Atomically reset every personal/in-memory state slice and ref mirror
  const resetAllInMemoryState = useCallback(
    (nextProfile?: ProfileState) => {
      const cleanProfile = nextProfile ? { ...nextProfile } : { ...DEFAULT_PROFILE };
      const cleanChecklist = makeSeedChecklist();
      const cleanPacking = makeSeedPacking();

      profileRef.current = cleanProfile;
      setProfile(cleanProfile);

      checklistRef.current = cleanChecklist;
      setChecklist(cleanChecklist);

      packingItemsRef.current = cleanPacking;
      setPackingItems(cleanPacking);

      expensesRef.current = [];
      setExpenses([]);

      fxRateRef.current = PROGRAM_INFO.defaultFxRate;
      setFxRateState(PROGRAM_INFO.defaultFxRate);

      includeUsjRef.current = false;
      setIncludeUsjState(false);

      dayNotesRef.current = [];
      setDayNotes([]);

      journalEntriesRef.current = [];
      setJournalEntries([]);

      setPollVotes([]);
      cloudCohortMessagesRef.current = [];
      setCloudCohortMessages([]);
      localCohortMessagesRef.current = [];
      setLocalCohortMessages([]);

      groupSplitsRef.current = [];
      setGroupSplits([]);
      setRawGroupCheckins([]);

      privateVaultCloudModeRef.current = 'local_only';
      setPrivateVaultCloudMode('local_only');
    },
    []
  );

  // Fetch group poll votes & board messages + subscribe to Realtime (only when signed in)
  const fetchPublicCohortData = useCallback(
    async (expectedUid?: string, expectedEpoch?: number) => {
      if (!isSupabaseConfigured || !supabase) return;
      const uid = expectedUid ?? activeUserIdRef.current;
      const epoch = expectedEpoch ?? sessionEpochRef.current;
      if (!uid || !isCurrentSession(uid, epoch)) return;

      setPollLoading(true);
      setCohortLoading(true);
      try {
        const [votesRes, msgsRes] = await Promise.all([
          supabase
            .from('w27_cohort_votes')
            .select('*')
            .eq('poll_key', JAN24_POLL_KEY)
            .order('created_at', { ascending: true }),
          supabase
            .from('w27_cohort_messages')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(60),
        ]);

        if (!isCurrentSession(uid, epoch)) return;

        if (!votesRes.error && votesRes.data) {
          const mapped: PollVoteItem[] = votesRes.data
            .filter(
              (r) =>
                r.option_key === 'usj' ||
                r.option_key === 'nara' ||
                r.option_key === 'west-kyoto'
            )
            .map((r) => ({
              id: r.id,
              pollKey: r.poll_key,
              optionKey: r.option_key as PollOptionKey,
              voterId: r.voter_id,
              voterName: r.voter_name || 'Student',
              createdAt: r.created_at,
            }));
          setPollVotes(mapped);
          writePrivateCacheDirect(uid, 'poll_votes', mapped);
        }

        if (!msgsRes.error && msgsRes.data) {
          const mappedMsgs: CohortMessageItem[] = msgsRes.data.map((r) => ({
            id: r.id,
            authorId: r.author_id,
            authorName: r.author_name,
            tag: normalizeCohortTag(r.tag),
            body: r.body,
            flightInfo: r.flight_info ?? '',
            createdAt: r.created_at,
            isLocalOnly: false,
          }));
          cloudCohortMessagesRef.current = mappedMsgs;
          setCloudCohortMessages(mappedMsgs);
        }
      } catch {
        // Gracefully continue with local state if offline
      } finally {
        if (isCurrentSession(uid, epoch)) {
          setPollLoading(false);
          setCohortLoading(false);
        }
      }
    },
    [isCurrentSession]
  );

  // Load strictly-isolated personal cloud data + cross-device private vault for signed-in user
  const syncUserCloudData = useCallback(
    async (signedInUser: User, epoch: number) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (!isCurrentSession(signedInUser.id, epoch)) return;
      const client = supabase;
      const loose = asLooseClient();
      const uid = signedInUser.id;

      await runCloudWrite(
        async () => {
          // Ensure server-side group membership row exists for @cit.edu or invite-code users
          try {
            const pendingCode = window.localStorage.getItem(PENDING_GROUP_CODE_KEY) ?? '';
            const metaCode =
              typeof signedInUser.user_metadata?.invite_code === 'string'
                ? signedInUser.user_metadata.invite_code
                : '';
            const joinCode = (pendingCode || metaCode).trim().toUpperCase();
            await client.rpc('w27_join_group', { p_code: joinCode });
            if (pendingCode) window.localStorage.removeItem(PENDING_GROUP_CODE_KEY);
          } catch {
            // Non-fatal if already a member or code not supplied
          }

          if (!isCurrentSession(uid, epoch)) return { error: null };

          const vaultPromise: Promise<LooseRpcResult<Record<string, unknown>>> = loose
            ? Promise.resolve(
                loose
                  .from('w27_user_private_state')
                  .select('state_json, state_version, updated_at')
                  .eq('user_id', uid)
                  .maybeSingle()
              ).catch(() => ({ data: null, error: { code: '42P01' }, status: 404 }))
            : Promise.resolve({ data: null, error: { code: '42P01' }, status: 404 });

          const [profileRes, checkRes, packRes, expRes, noteRes, vaultRes] = await Promise.all([
            client.from('w27_profiles').select('*').eq('id', uid).maybeSingle(),
            client.from('w27_checklist_items').select('*').eq('user_id', uid),
            client
              .from('w27_packing_items')
              .select('*')
              .eq('user_id', uid)
              .order('created_at', { ascending: true }),
            client
              .from('w27_expenses')
              .select('*')
              .eq('user_id', uid)
              .order('created_at', { ascending: false }),
            client
              .from('w27_day_notes')
              .select('*')
              .eq('user_id', uid)
              .order('created_at', { ascending: false }),
            vaultPromise,
          ]);

          if (!isCurrentSession(uid, epoch)) return { error: null };

          // ALWAYS replace personal slices when cloud query succeeds (NEVER inherit previous user!)
          if (!profileRes.error) {
            const nextProfile: ProfileState = profileRes.data
              ? {
                  displayName: (
                    profileRes.data.display_name ||
                    signedInUser.email?.split('@')[0] ||
                    'CIT-U Student'
                  ).slice(0, 80),
                  university: (profileRes.data.university || 'CIT-U').slice(0, 80),
                  avatarColor: profileRes.data.avatar_color || '#141413',
                  arrivalFlight: profileRes.data.arrival_flight ?? '',
                  arrivalTime: profileRes.data.arrival_time ?? '15:30',
                  departureFlight: profileRes.data.departure_flight ?? '',
                  departureTime: profileRes.data.departure_time ?? '16:45',
                }
              : buildDefaultProfileForUser(signedInUser);
            profileRef.current = nextProfile;
            setProfile(nextProfile);
            writePrivateCacheDirect(uid, 'profile', nextProfile);
          }

          if (!checkRes.error) {
            const rows = checkRes.data ?? [];
            const map = new Map(rows.map((row) => [row.item_key, row]));
            const nextChecklist: ChecklistStateItem[] = PRE_DEPARTURE_CHECKLIST.map((seed) => {
              const match = map.get(seed.itemKey);
              return {
                ...seed,
                isDone: match ? Boolean(match.is_done) : false,
                notes: match?.notes ?? '',
              };
            });
            checklistRef.current = nextChecklist;
            setChecklist(nextChecklist);
            writePrivateCacheDirect(uid, 'checklist', serializeChecklistCompact(nextChecklist));
          }

          if (!packRes.error) {
            const rows = packRes.data ?? [];
            const nextPacking: PackingItem[] =
              rows.length > 0
                ? (() => {
                    const bagMap = readUserJson<Record<string, PackingItem['bag']>>(
                      uid,
                      'packing_bag_map',
                      {}
                    );
                    return rows.map((row) => ({
                      id: row.id,
                      title: row.title,
                      category: normalizePackingCategory(row.category),
                      weightG: clampWeightG(row.weight_g ?? 0),
                      bag: inferBagFromSeed(row.title, row.category, bagMap),
                      isPacked: Boolean(row.is_packed),
                      isEssential: Boolean(row.is_essential),
                      note: DEFAULT_PACKING_ITEMS.find((s) => s.title === row.title)?.note,
                    }));
                  })()
                : makeSeedPacking();
            packingItemsRef.current = nextPacking;
            setPackingItems(nextPacking);
            writePrivateCacheDirect(uid, 'packing', nextPacking);
            writePrivateCacheDirect(uid, 'packing_bag_map', serializePackingBagMap(nextPacking));
          }

          if (!expRes.error) {
            const nextExpenses: ExpenseItem[] = (expRes.data ?? []).map((row) => ({
              id: row.id,
              title: row.title,
              category: normalizeExpenseCategory(row.category),
              amountJpy: clampAmountJpy(row.amount_jpy ?? 0),
              fxRate: clampFxRate(row.fx_rate ?? PROGRAM_INFO.defaultFxRate),
              spentDate: row.spent_date ?? '2027-01-17',
              paymentMethod: normalizePaymentMethod(row.payment_method),
              notes: row.notes ?? '',
              createdAt: row.created_at,
            }));
            expensesRef.current = nextExpenses;
            setExpenses(nextExpenses);
            writePrivateCacheDirect(uid, 'expenses', nextExpenses);
          }

          if (!noteRes.error) {
            const nextNotes: DayNoteItem[] = (noteRes.data ?? []).map((row) => ({
              id: row.id,
              tripDay: row.trip_day,
              title: row.title,
              timeSlot: row.time_slot ?? '',
              location: row.location ?? '',
              notes: row.notes ?? '',
              createdAt: row.created_at,
            }));
            dayNotesRef.current = nextNotes;
            setDayNotes(nextNotes);
            writePrivateCacheDirect(uid, 'day_notes', nextNotes);
          }

          // Cross-device private vault hydration (silent fallback if 004 migration not yet run)
          if (vaultRes.error) {
            if (isMissingTableError(vaultRes.error, vaultRes.status)) {
              privateVaultCloudModeRef.current = 'local_only';
              setPrivateVaultCloudMode('local_only');
            }
          } else {
            privateVaultCloudModeRef.current = 'cloud';
            setPrivateVaultCloudMode('cloud');
            const cloudJson = vaultRes.data?.state_json;
            if (cloudJson && typeof cloudJson === 'object' && !Array.isArray(cloudJson)) {
              const snapshot = cloudJson as Record<string, unknown>;
              applyUserVaultSnapshot(uid, snapshot);

              if (Array.isArray(snapshot.journal_entries)) {
                const validEntries = (snapshot.journal_entries as JournalEntry[]).filter(
                  (j) => j && typeof j.dateIso === 'string' && typeof j.text === 'string'
                );
                journalEntriesRef.current = validEntries;
                setJournalEntries(validEntries);
              }
              if (typeof snapshot.fx_rate === 'number') {
                const clamped = clampFxRate(snapshot.fx_rate);
                fxRateRef.current = clamped;
                setFxRateState(clamped);
              }
              if (typeof snapshot.include_usj === 'boolean') {
                includeUsjRef.current = snapshot.include_usj;
                setIncludeUsjState(snapshot.include_usj);
              }
              emitVaultHydrated(uid);
            } else {
              // First login after 004 migration: push any existing local vault slices up once
              const localSnap = collectUserVaultSnapshot(uid);
              if (Object.keys(localSnap).length > 0) {
                void pushPrivateVaultSnapshot(uid, epoch);
              }
            }
          }

          const firstErr =
            profileRes.error ?? checkRes.error ?? packRes.error ?? expRes.error ?? noteRes.error;
          return firstErr ? { error: firstErr } : { error: null };
        },
        { userId: uid, epoch }
      );
    },
    [isCurrentSession, pushPrivateVaultSnapshot, runCloudWrite]
  );

  // Activate a signed-in user session with full isolation, legacy migration, and epoch bump
  const activateUserSession = useCallback(
    (nextUser: User, options?: { forceReload?: boolean }) => {
      if (!options?.forceReload && activeUserIdRef.current === nextUser.id) {
        setUser(nextUser);
        return;
      }

      sessionEpochRef.current += 1;
      const epoch = sessionEpochRef.current;

      resetCloudSyncTracker();
      hydratedUserIdRef.current = null;
      activeUserIdRef.current = nextUser.id;

      // Migrate (if safe) and ALWAYS purge every legacy global key immediately
      migrateLegacyStorageForUser(nextUser.id);

      // Hydrate strictly from this user's isolated namespace (never global keys!)
      const defaultProfile = buildDefaultProfileForUser(nextUser);
      const savedProfile = readUserJson<Partial<ProfileState>>(nextUser.id, 'profile', {});
      const nextProfile: ProfileState = {
        ...defaultProfile,
        ...savedProfile,
        displayName: (savedProfile.displayName || defaultProfile.displayName).slice(0, 80),
        university: (savedProfile.university || defaultProfile.university).slice(0, 80),
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);

      const savedChecklist = readUserJson<Record<string, { isDone: boolean; notes: string }>>(
        nextUser.id,
        'checklist',
        {}
      );
      const nextChecklist = PRE_DEPARTURE_CHECKLIST.map((seed) => ({
        ...seed,
        isDone: Boolean(savedChecklist?.[seed.itemKey]?.isDone),
        notes: savedChecklist?.[seed.itemKey]?.notes ?? '',
      }));
      checklistRef.current = nextChecklist;
      setChecklist(nextChecklist);

      const savedPacking = readUserJson<PackingItem[] | null>(nextUser.id, 'packing', null);
      const nextPacking =
        savedPacking && Array.isArray(savedPacking) && savedPacking.length > 0
          ? savedPacking
          : makeSeedPacking();
      packingItemsRef.current = nextPacking;
      setPackingItems(nextPacking);

      const savedExpenses = readUserJson<ExpenseItem[]>(nextUser.id, 'expenses', []);
      const nextExpenses = Array.isArray(savedExpenses) ? savedExpenses : [];
      expensesRef.current = nextExpenses;
      setExpenses(nextExpenses);

      const savedFx = readUserJson<number>(nextUser.id, 'fx_rate', PROGRAM_INFO.defaultFxRate);
      const nextFx = clampFxRate(savedFx);
      fxRateRef.current = nextFx;
      setFxRateState(nextFx);

      const savedUsj = readUserJson<boolean>(nextUser.id, 'include_usj', false);
      const nextUsj = Boolean(savedUsj);
      includeUsjRef.current = nextUsj;
      setIncludeUsjState(nextUsj);

      const savedDayNotes = readUserJson<DayNoteItem[]>(nextUser.id, 'day_notes', []);
      const nextNotes = Array.isArray(savedDayNotes) ? savedDayNotes : [];
      dayNotesRef.current = nextNotes;
      setDayNotes(nextNotes);

      const savedJournal = readUserJson<JournalEntry[]>(nextUser.id, 'journal_entries', []);
      const nextJournal = Array.isArray(savedJournal) ? savedJournal : [];
      journalEntriesRef.current = nextJournal;
      setJournalEntries(nextJournal);

      const savedVotes = readUserJson<PollVoteItem[]>(nextUser.id, 'poll_votes', []);
      setPollVotes(Array.isArray(savedVotes) ? savedVotes : []);

      const savedLocalMsgs = readUserJson<CohortMessageItem[]>(
        nextUser.id,
        'local_cohort_messages',
        []
      );
      const nextLocalMsgs = Array.isArray(savedLocalMsgs) ? savedLocalMsgs : [];
      localCohortMessagesRef.current = nextLocalMsgs;
      setLocalCohortMessages(nextLocalMsgs);

      cloudCohortMessagesRef.current = [];
      setCloudCohortMessages([]);
      groupSplitsRef.current = [];
      setGroupSplits([]);
      setRawGroupCheckins([]);

      hydratedUserIdRef.current = nextUser.id;
      setUser(nextUser);
      setAuthNotice(null);
      emitVaultHydrated(nextUser.id);

      void syncUserCloudData(nextUser, epoch);
    },
    [resetCloudSyncTracker, syncUserCloudData]
  );

  // Deactivate current user session cleanly, wiping memory and optionally device cache
  const deactivateUserSession = useCallback(
    (options?: { purgeDevice?: boolean }) => {
      const prevUid = activeUserIdRef.current;
      sessionEpochRef.current += 1;
      activeUserIdRef.current = null;
      hydratedUserIdRef.current = null;
      resetCloudSyncTracker();

      if (options?.purgeDevice) {
        purgeUserLocalData(prevUid ?? '');
      }

      resetAllInMemoryState();
      setUser(null);
      setAuthModalOpen(false);
      setCommandPaletteOpen(false);
      setPrintSheetOpen(false);
      setFlywireDrawerOpen(false);
      setAssistantOpen(false);
      setAssistantPrefill(null);
      setAssistantIntent(null);
      setSimulatedOsakaDay(null);
      setGetMeHomeOpen(false);
      setCheckpointDeckOpen(false);
      setReportModalOpen(false);
      setPresentationCoachOpen(false);
      setSyncStatus('local');
      emitVaultHydrated(null);
    },
    [resetAllInMemoryState, resetCloudSyncTracker]
  );

  // Detect Supabase auth callback error params (e.g. otp_expired / Outlook Safe Links pre-scan)
  useEffect(() => {
    try {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const searchParams = new URLSearchParams(window.location.search.replace(/^\?/, ''));
      const err = hashParams.get('error') ?? searchParams.get('error');
      const errCode = hashParams.get('error_code') ?? searchParams.get('error_code');
      const errDesc =
        hashParams.get('error_description') ?? searchParams.get('error_description');

      if (err || errCode || errDesc) {
        window.history.replaceState(null, '', window.location.pathname || '/');
        const decodedDesc = (errDesc ?? '').replace(/\+/g, ' ').trim();
        const isExpiredOrOtp =
          errCode === 'otp_expired' ||
          err === 'access_denied' ||
          /expired|invalid/i.test(decodedDesc);

        setAuthNotice(
          isExpiredOrOtp
            ? 'That email link expired or was pre-opened by an email security scanner (such as Outlook Safe Links). Sign in below with your Email & Password.'
            : decodedDesc
              ? `${decodedDesc}. Sign in below with your Email & Password.`
              : 'That verification link could not be completed. Sign in below with your Email & Password.'
        );
        setAuthModalOpen(true);
      }
    } catch {
      // Ignore malformed URL hash/query
    }
  }, []);

  // Init auth session listener + cross-tab account switch guard
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }

    const client = supabase;
    let mounted = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const sessionUser = data.session?.user ?? null;
        setAuthLoading(false);
        if (sessionUser) {
          activateUserSession(sessionUser);
        } else {
          deactivateUserSession({ purgeDevice: false });
        }
      })
      .catch(() => {
        if (!mounted) return;
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setAuthLoading(false);
      if (nextUser) {
        activateUserSession(nextUser);
      } else {
        deactivateUserSession({ purgeDevice: true });
      }
    });

    // Cross-tab account switch / sign-out guard on Supabase auth key
    const handleStorageEvent = (event: StorageEvent) => {
      if (!mounted) return;
      if (event.key !== null && event.key !== AUTH_STORAGE_KEY) return;
      void client.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        const nextUser = data.session?.user ?? null;
        if (!nextUser) {
          if (activeUserIdRef.current !== null) {
            deactivateUserSession({ purgeDevice: true });
          }
        } else if (activeUserIdRef.current !== nextUser.id) {
          activateUserSession(nextUser, { forceReload: true });
        }
      });
    };
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, [activateUserSession, deactivateUserSession]);

  // Fetch group poll votes & board messages + subscribe to Realtime ONLY when signed in
  useEffect(() => {
    if (!user || !isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const uid = user.id;
    const epoch = sessionEpochRef.current;

    void fetchPublicCohortData(uid, epoch);

    const channel = client
      .channel(`w27-cohort-realtime-${uid.slice(0, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'w27_cohort_votes' },
        () => {
          void fetchPublicCohortData(uid, epoch);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'w27_cohort_messages' },
        () => {
          void fetchPublicCohortData(uid, epoch);
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [fetchPublicCohortData, user?.id]);

  // Pack C: Fetch 12-Student Group Splits & Check-Ins + Realtime ONLY when signed in,
  // with silent zero-error fallback to per-user isolated storage if 003 SQL migration isn't run yet.
  const fetchPackCMultiplayer = useCallback(
    async (
      signedInUser: User,
      epoch: number,
      opts?: { splitsOnly?: boolean; checkinsOnly?: boolean }
    ): Promise<{ splitsCloud: boolean; checkinsCloud: boolean }> => {
      const uid = signedInUser.id;
      if (!isCurrentSession(uid, epoch)) {
        return { splitsCloud: false, checkinsCloud: false };
      }

      if (!isSupabaseConfigured || !supabase) {
        if (!opts?.checkinsOnly) {
          setGroupSplitsSyncMode('local_preview');
          const savedSplits = readUserJson<GroupSplitItem[]>(uid, 'group_splits_local', []);
          const cleanSplits = Array.isArray(savedSplits) ? savedSplits : [];
          groupSplitsRef.current = cleanSplits;
          setGroupSplits(cleanSplits);
        }
        if (!opts?.splitsOnly) {
          setCheckinsSyncMode('local_preview');
          const savedCheckins = readUserJson<GroupCheckInItem[]>(uid, 'checkins_local', []);
          const nowMs = Date.now();
          setRawGroupCheckins(
            Array.isArray(savedCheckins)
              ? savedCheckins.filter((c) => Date.parse(c.expiresAt) > nowMs)
              : []
          );
          setCheckinNowMs(nowMs);
        }
        return { splitsCloud: false, checkinsCloud: false };
      }

      let splitsCloud = groupSplitsSyncModeRef.current === 'cloud';
      let checkinsCloud = checkinsSyncModeRef.current === 'cloud';

      const loadSplits = async () => {
        if (opts?.checkinsOnly) return;
        try {
          const res = await supabase!
            .from('w27_group_splits')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(120);

          if (!isCurrentSession(uid, epoch)) return;

          if (res.error) {
            if (isMissingTableError(res.error, res.status)) {
              splitsCloud = false;
              setGroupSplitsSyncMode('local_preview');
              const localSaved = readUserJson<GroupSplitItem[]>(uid, 'group_splits_local', []);
              const cleanSplits = Array.isArray(localSaved) ? localSaved : [];
              groupSplitsRef.current = cleanSplits;
              setGroupSplits(cleanSplits);
            }
            return;
          }

          splitsCloud = true;
          setGroupSplitsSyncMode('cloud');
          const mapped: GroupSplitItem[] = (res.data ?? []).map((row) => ({
            id: row.id,
            createdBy: row.created_by,
            title: row.title,
            paidByName: row.paid_by_name,
            amountJpy: clampAmountJpy(row.amount_jpy ?? 0),
            participants: Array.isArray(row.participants) ? row.participants : [],
            spentDate: row.spent_date ?? row.created_at.slice(0, 10),
            notes: row.notes ?? '',
            isSettled: Boolean(row.is_settled),
            createdAt: row.created_at,
            isLocalOnly: false,
          }));
          groupSplitsRef.current = mapped;
          setGroupSplits(mapped);
        } catch {
          if (!isCurrentSession(uid, epoch)) return;
          splitsCloud = false;
          setGroupSplitsSyncMode('local_preview');
          const localSaved = readUserJson<GroupSplitItem[]>(uid, 'group_splits_local', []);
          const cleanSplits = Array.isArray(localSaved) ? localSaved : [];
          groupSplitsRef.current = cleanSplits;
          setGroupSplits(cleanSplits);
        }
      };

      const loadCheckins = async () => {
        if (opts?.splitsOnly) return;
        try {
          const nowIso = new Date().toISOString();
          const res = await supabase!
            .from('w27_checkins')
            .select('*')
            .gt('expires_at', nowIso)
            .order('updated_at', { ascending: false })
            .limit(40);

          if (!isCurrentSession(uid, epoch)) return;

          if (res.error) {
            if (isMissingTableError(res.error, res.status)) {
              checkinsCloud = false;
              setCheckinsSyncMode('local_preview');
              const localSaved = readUserJson<GroupCheckInItem[]>(uid, 'checkins_local', []);
              const nowMs = Date.now();
              setRawGroupCheckins(
                Array.isArray(localSaved)
                  ? localSaved.filter((c) => Date.parse(c.expiresAt) > nowMs)
                  : []
              );
              setCheckinNowMs(nowMs);
            }
            return;
          }

          checkinsCloud = true;
          setCheckinsSyncMode('cloud');
          const mapped: GroupCheckInItem[] = (res.data ?? []).map((row) => ({
            userId: row.user_id,
            displayName: row.display_name,
            nodeId: row.node_id,
            note: row.note ?? '',
            openToJoin: Boolean(row.open_to_join),
            expiresAt: row.expires_at,
            updatedAt: row.updated_at,
            isLocalOnly: false,
          }));
          setRawGroupCheckins(mapped);
          setCheckinNowMs(Date.now());
        } catch {
          if (!isCurrentSession(uid, epoch)) return;
          checkinsCloud = false;
          setCheckinsSyncMode('local_preview');
          const localSaved = readUserJson<GroupCheckInItem[]>(uid, 'checkins_local', []);
          const nowMs = Date.now();
          setRawGroupCheckins(
            Array.isArray(localSaved)
              ? localSaved.filter((c) => Date.parse(c.expiresAt) > nowMs)
              : []
          );
          setCheckinNowMs(nowMs);
        }
      };

      await Promise.all([loadSplits(), loadCheckins()]);
      return { splitsCloud, checkinsCloud };
    },
    [isCurrentSession]
  );

  useEffect(() => {
    if (!user) {
      groupSplitsRef.current = [];
      setGroupSplits([]);
      setRawGroupCheckins([]);
      return;
    }

    let cancelled = false;
    let activeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    const client = supabase;
    const currentUser = user;
    const epoch = sessionEpochRef.current;

    void fetchPackCMultiplayer(currentUser, epoch).then(({ splitsCloud, checkinsCloud }) => {
      if (cancelled || !client || !isSupabaseConfigured) return;
      if (!isCurrentSession(currentUser.id, epoch)) return;
      if (!splitsCloud && !checkinsCloud) return;

      let channel = client.channel(`w27-packc-realtime-${currentUser.id.slice(0, 8)}`);
      if (splitsCloud) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'w27_group_splits' },
          () => {
            void fetchPackCMultiplayer(currentUser, epoch, { splitsOnly: true });
          }
        );
      }
      if (checkinsCloud) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'w27_checkins' },
          () => {
            void fetchPackCMultiplayer(currentUser, epoch, { checkinsOnly: true });
          }
        );
      }
      activeChannel = channel.subscribe();
    });

    return () => {
      cancelled = true;
      if (activeChannel && client) {
        void client.removeChannel(activeChannel);
      }
    };
  }, [fetchPackCMultiplayer, isCurrentSession, user?.id]);

  // Periodically prune expired check-ins reactively every 30s while active
  useEffect(() => {
    if (!user || rawGroupCheckins.length === 0) return;
    const timer = window.setInterval(() => {
      setCheckinNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [rawGroupCheckins.length, user]);

  // Auth methods
  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Cloud sync is not configured in this environment.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }, []);

  const signUpWithPassword = useCallback(
    async (email: string, password: string, displayName: string, inviteCode?: string) => {
      if (!supabase) return { error: 'Sign-in is not configured in this environment.' };
      const normalizedEmail = email.trim().toLowerCase();
      const normalizedCode = (inviteCode ?? '').trim().toUpperCase();
      const isCitu = normalizedEmail.endsWith('@cit.edu');

      if (!isCitu && normalizedCode !== 'WINTER2027') {
        return {
          error:
            'Please enter the valid trip group code (ask your trip organizer) or use your @cit.edu email.',
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            display_name: (displayName.trim() || normalizedEmail.split('@')[0]).slice(0, 80),
            university: 'CIT-U',
            invite_code: normalizedCode || (isCitu ? 'WINTER2027' : undefined),
          },
        },
      });
      if (error) return { error: error.message };
      if (normalizedCode) {
        try {
          window.localStorage.setItem(PENDING_GROUP_CODE_KEY, normalizedCode);
        } catch {
          // ignore
        }
      }
      if (data.session) {
        try {
          await supabase.rpc('w27_join_group', { p_code: normalizedCode || '' });
          window.localStorage.removeItem(PENDING_GROUP_CODE_KEY);
        } catch {
          // Handled again inside syncUserCloudData
        }
      }
      return {
        error: null,
        needsConfirmation: Boolean(data.user && !data.session),
      };
    },
    []
  );

  const signInWithMagicLink = useCallback(async (email: string) => {
    if (!supabase) return { error: 'Cloud sync is not configured in this environment.' };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    return { error: error ? error.message : null };
  }, []);

  const signOut = useCallback(async () => {
    deactivateUserSession({ purgeDevice: true });
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Proceed cleanly even if network sign-out fails
      }
    }
  }, [deactivateUserSession]);

  const updateProfile = useCallback(
    async (patch: Partial<ProfileState>) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const merged: ProfileState = {
        ...profileRef.current,
        ...patch,
        displayName: (patch.displayName ?? profileRef.current.displayName).trim().slice(0, 80) || 'CIT-U Student',
        university: (patch.university ?? profileRef.current.university).trim().slice(0, 80) || 'CIT-U',
        arrivalFlight: (patch.arrivalFlight ?? profileRef.current.arrivalFlight).trim().slice(0, 24),
        arrivalTime: (patch.arrivalTime ?? profileRef.current.arrivalTime).trim().slice(0, 12),
        departureFlight: (patch.departureFlight ?? profileRef.current.departureFlight).trim().slice(0, 24),
        departureTime: (patch.departureTime ?? profileRef.current.departureTime).trim().slice(0, 12),
      };
      profileRef.current = merged;
      setProfile(merged);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'profile', merged);
      }

      if (uid && supabase) {
        const client = supabase;
        await runCloudWrite(
          () =>
            client.from('w27_profiles').upsert({
              id: uid,
              display_name: merged.displayName,
              university: merged.university,
              avatar_color: merged.avatarColor,
              arrival_flight: merged.arrivalFlight || null,
              arrival_time: merged.arrivalTime || null,
              departure_flight: merged.departureFlight || null,
              departure_time: merged.departureTime || null,
              updated_at: new Date().toISOString(),
            }),
          { userId: uid, epoch }
        );
      }
    },
    [runCloudWrite]
  );

  // Nightly Voice Journal actions (strictly per-user + cloud vault synced)
  const saveJournalEntry = useCallback((entry: Omit<JournalEntry, 'updatedAt'>) => {
    const uid = activeUserIdRef.current;
    if (!uid) return;
    const cleanText = entry.text.trim().slice(0, 4000);
    if (!cleanText) return;
    const updated: JournalEntry = {
      ...entry,
      text: cleanText,
      updatedAt: new Date().toISOString(),
    };
    const next = [
      ...journalEntriesRef.current.filter((e) => e.dateIso !== entry.dateIso),
      updated,
    ].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    journalEntriesRef.current = next;
    setJournalEntries(next);
    if (hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'journal_entries', next);
    }
  }, []);

  const deleteJournalEntry = useCallback((dateIso: string) => {
    const uid = activeUserIdRef.current;
    if (!uid) return;
    const next = journalEntriesRef.current.filter((e) => e.dateIso !== dateIso);
    journalEntriesRef.current = next;
    setJournalEntries(next);
    if (hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'journal_entries', next);
    }
  }, []);

  // Checklist actions
  const persistChecklistMutation = useCallback(
    (snapshot: ChecklistStateItem, nextList: ChecklistStateItem[]) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      checklistRef.current = nextList;
      setChecklist(nextList);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'checklist', serializeChecklistCompact(nextList));
      }
      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () =>
            client.from('w27_checklist_items').upsert(
              {
                user_id: uid,
                item_key: snapshot.itemKey,
                title: snapshot.title.slice(0, 160),
                category: snapshot.category,
                due_date: snapshot.dueDateIso,
                is_done: snapshot.isDone,
                notes: snapshot.notes ? snapshot.notes.slice(0, 1000) : null,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id,item_key' }
            ),
          { userId: uid, epoch }
        );
      }
    },
    [runCloudWrite]
  );

  const toggleChecklistItem = useCallback(
    (itemKey: string) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, isDone: !existing.isDone };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      persistChecklistMutation(snapshot, nextList);
    },
    [persistChecklistMutation]
  );

  const setChecklistItemDone = useCallback(
    (itemKey: string, isDone: boolean) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, isDone };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      persistChecklistMutation(snapshot, nextList);
    },
    [persistChecklistMutation]
  );

  const updateChecklistNote = useCallback(
    (itemKey: string, note: string) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, notes: note.slice(0, 1000) };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      persistChecklistMutation(snapshot, nextList);
    },
    [persistChecklistMutation]
  );

  // Packing actions
  const persistLocalPacking = useCallback((uid: string | null, nextList: PackingItem[]) => {
    packingItemsRef.current = nextList;
    setPackingItems(nextList);
    if (uid && hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'packing', nextList);
      writeUserJson(uid, 'packing_bag_map', serializePackingBagMap(nextList));
    }
  }, []);

  const togglePackingItem = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const existing = packingItemsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const snap: PackingItem = { ...existing, isPacked: !existing.isPacked };
      const nextList = packingItemsRef.current.map((item) => (item.id === id ? snap : item));
      persistLocalPacking(uid, nextList);

      if (uid && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          snap.id
        );
        if (isUuid) {
          const client = supabase;
          void runCloudWrite(
            () =>
              client
                .from('w27_packing_items')
                .update({ is_packed: snap.isPacked })
                .eq('id', snap.id)
                .eq('user_id', uid),
            { userId: uid, epoch }
          );
        }
      }
    },
    [persistLocalPacking, runCloudWrite]
  );

  const togglePackingEssential = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const existing = packingItemsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const snap: PackingItem = { ...existing, isEssential: !existing.isEssential };
      const nextList = packingItemsRef.current.map((item) => (item.id === id ? snap : item));
      persistLocalPacking(uid, nextList);

      if (uid && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          snap.id
        );
        if (isUuid) {
          const client = supabase;
          void runCloudWrite(
            () =>
              client
                .from('w27_packing_items')
                .update({ is_essential: snap.isEssential })
                .eq('id', snap.id)
                .eq('user_id', uid),
            { userId: uid, epoch }
          );
        }
      }
    },
    [persistLocalPacking, runCloudWrite]
  );

  const addPackingItem = useCallback(
    (input: NewPackingInput): string => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const title = input.title.trim().slice(0, 160);
      if (!title) return '';
      const id = makeUuid();
      const newItem: PackingItem = {
        id,
        title,
        category: normalizePackingCategory(input.category),
        weightG: clampWeightG(input.weightG),
        bag: input.bag === 'carry-on' ? 'carry-on' : 'check-in',
        isPacked: false,
        isEssential: Boolean(input.isEssential),
        note: input.note?.trim().slice(0, 240) || undefined,
      };
      const nextList = [newItem, ...packingItemsRef.current];
      persistLocalPacking(uid, nextList);

      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () =>
            client.from('w27_packing_items').insert({
              id: newItem.id,
              user_id: uid,
              title: newItem.title,
              category: newItem.category,
              weight_g: newItem.weightG,
              is_packed: false,
              is_essential: newItem.isEssential,
            }),
          { userId: uid, epoch }
        );
      }
      return id;
    },
    [persistLocalPacking, runCloudWrite]
  );

  const deletePackingItem = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const nextList = packingItemsRef.current.filter((item) => item.id !== id);
      persistLocalPacking(uid, nextList);

      if (uid && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (isUuid) {
          const client = supabase;
          void runCloudWrite(
            () => client.from('w27_packing_items').delete().eq('id', id).eq('user_id', uid),
            { userId: uid, epoch }
          );
        }
      }
    },
    [persistLocalPacking, runCloudWrite]
  );

  const resetPackingItems = useCallback(() => {
    const uid = activeUserIdRef.current;
    persistLocalPacking(uid, makeSeedPacking());
  }, [persistLocalPacking]);

  // Track browser online/offline state
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch cached/live Osaka weather and JPY→PHP exchange rate ONLY after sign-in
  const refreshLiveWeather = useCallback(async () => {
    const data = await fetchOsakaWeather(true);
    if (data) setLiveWeather(data);
  }, []);

  const refreshLiveFx = useCallback(async (applyImmediately = false) => {
    setLiveFxLoading(true);
    try {
      const data = await fetchLiveJpyToPhp(true);
      const uid = activeUserIdRef.current;
      if (data) {
        setLiveFxRate(data.rate);
        setLiveFxUpdatedAt(data.fetchedAt);
        const hasManual = readUserJson<boolean>(uid, 'fx_manual', false);
        if (applyImmediately || !hasManual) {
          const nextRate = clampFxRate(data.rate);
          fxRateRef.current = nextRate;
          setFxRateState(nextRate);
          if (uid && hydratedUserIdRef.current === uid) {
            writeUserJson(uid, 'fx_rate', nextRate);
            if (applyImmediately) writeUserJson(uid, 'fx_manual', false);
          }
        }
      }
    } finally {
      setLiveFxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const uid = user.id;

    void fetchOsakaWeather(false).then((data) => {
      if (active && data) setLiveWeather(data);
    });

    void fetchLiveJpyToPhp(false).then((data) => {
      if (!active || !data || activeUserIdRef.current !== uid) return;
      setLiveFxRate(data.rate);
      setLiveFxUpdatedAt(data.fetchedAt);
      const hasManual = readUserJson<boolean>(uid, 'fx_manual', false);
      if (!hasManual) {
        const nextRate = clampFxRate(data.rate);
        fxRateRef.current = nextRate;
        setFxRateState(nextRate);
      }
    });

    return () => {
      active = false;
    };
  }, [user?.id]);

  // Budget & Expense actions
  const setFxRate = useCallback((rate: number) => {
    if (!Number.isFinite(rate) || rate < 0.05 || rate > 5) return;
    const nextRate = clampFxRate(rate);
    fxRateRef.current = nextRate;
    setFxRateState(nextRate);
    const uid = activeUserIdRef.current;
    if (uid && hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'fx_rate', nextRate);
      writeUserJson(uid, 'fx_manual', true);
    }
  }, []);

  const setIncludeUsj = useCallback((include: boolean) => {
    const next = Boolean(include);
    includeUsjRef.current = next;
    setIncludeUsjState(next);
    const uid = activeUserIdRef.current;
    if (uid && hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'include_usj', next);
    }
  }, []);

  const addExpense = useCallback(
    (input: NewExpenseInput): string => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const title = input.title.trim().slice(0, 160);
      const amountJpy = clampAmountJpy(input.amountJpy);
      if (!title || amountJpy <= 0) return '';

      const id = makeUuid();
      const createdAt = new Date().toISOString();
      const newExpense: ExpenseItem = {
        id,
        title,
        category: normalizeExpenseCategory(input.category),
        amountJpy,
        fxRate: clampFxRate(input.fxRate ?? fxRateRef.current),
        spentDate: (input.spentDate || '2027-01-17').slice(0, 20),
        paymentMethod: normalizePaymentMethod(input.paymentMethod),
        notes: (input.notes ?? '').trim().slice(0, 500),
        createdAt,
      };

      const nextList = [newExpense, ...expensesRef.current];
      expensesRef.current = nextList;
      setExpenses(nextList);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'expenses', nextList);
      }

      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () =>
            client.from('w27_expenses').insert({
              id: newExpense.id,
              user_id: uid,
              title: newExpense.title,
              category: newExpense.category,
              amount_jpy: newExpense.amountJpy,
              fx_rate: newExpense.fxRate,
              spent_date: newExpense.spentDate,
              payment_method: newExpense.paymentMethod,
              notes: newExpense.notes || null,
            }),
          { userId: uid, epoch }
        );
      }
      return id;
    },
    [runCloudWrite]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const nextList = expensesRef.current.filter((item) => item.id !== id);
      expensesRef.current = nextList;
      setExpenses(nextList);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'expenses', nextList);
      }

      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () => client.from('w27_expenses').delete().eq('id', id).eq('user_id', uid),
          { userId: uid, epoch }
        );
      }
    },
    [runCloudWrite]
  );

  // Day Notes actions
  const addDayNote = useCallback(
    (input: NewDayNoteInput): string => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const title = input.title.trim().slice(0, 160);
      if (!title) return '';

      const id = makeUuid();
      const createdAt = new Date().toISOString();
      const newNote: DayNoteItem = {
        id,
        tripDay: (input.tripDay || '2027-01-17').slice(0, 20),
        title,
        timeSlot: (input.timeSlot ?? '').trim().slice(0, 40),
        location: (input.location ?? '').trim().slice(0, 120),
        notes: (input.notes ?? '').trim().slice(0, 2000),
        createdAt,
      };

      const nextList = [newNote, ...dayNotesRef.current];
      dayNotesRef.current = nextList;
      setDayNotes(nextList);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'day_notes', nextList);
      }

      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () =>
            client.from('w27_day_notes').insert({
              id: newNote.id,
              user_id: uid,
              trip_day: newNote.tripDay,
              title: newNote.title,
              time_slot: newNote.timeSlot || null,
              location: newNote.location || null,
              notes: newNote.notes || null,
            }),
          { userId: uid, epoch }
        );
      }
      return id;
    },
    [runCloudWrite]
  );

  const deleteDayNote = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const nextList = dayNotesRef.current.filter((item) => item.id !== id);
      dayNotesRef.current = nextList;
      setDayNotes(nextList);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'day_notes', nextList);
      }

      if (uid && supabase) {
        const client = supabase;
        void runCloudWrite(
          () => client.from('w27_day_notes').delete().eq('id', id).eq('user_id', uid),
          { userId: uid, epoch }
        );
      }
    },
    [runCloudWrite]
  );

  // Sunday Jan 24 Poll voting
  const myVoteOption = useMemo<PollOptionKey | null>(() => {
    const found = pollVotes.find((v) => v.voterId === activeVoterId);
    return found ? found.optionKey : null;
  }, [activeVoterId, pollVotes]);

  const castPollVote = useCallback(
    async (optionKey: PollOptionKey, voterName?: string) => {
      const uid = activeUserIdRef.current;
      const displayName = (
        voterName?.trim() ||
        profileRef.current.displayName ||
        'CIT-U Student'
      ).slice(0, 40);
      const existing = pollVotes.find((v) => v.voterId === activeVoterId);
      const isTogglingOff = existing?.optionKey === optionKey;

      let nextVotes: PollVoteItem[];
      if (isTogglingOff) {
        nextVotes = pollVotes.filter((v) => v.voterId !== activeVoterId);
      } else {
        const nextVote: PollVoteItem = {
          id: existing?.id ?? makeUuid(),
          pollKey: JAN24_POLL_KEY,
          optionKey,
          voterId: activeVoterId,
          voterName: displayName,
          createdAt: new Date().toISOString(),
        };
        nextVotes = [...pollVotes.filter((v) => v.voterId !== activeVoterId), nextVote];
      }
      setPollVotes(nextVotes);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'poll_votes', nextVotes);
      }

      if (!isSupabaseConfigured || !supabase || !uid) return;

      try {
        if (isTogglingOff) {
          await supabase
            .from('w27_cohort_votes')
            .delete()
            .eq('poll_key', JAN24_POLL_KEY)
            .eq('voter_id', uid);
        } else {
          await supabase.from('w27_cohort_votes').upsert(
            {
              poll_key: JAN24_POLL_KEY,
              option_key: optionKey,
              voter_id: uid,
              voter_name: displayName,
            },
            { onConflict: 'poll_key,voter_id' }
          );
        }
      } catch {
        // Optimistic local vote preserved cleanly
      }
    },
    [activeVoterId, pollVotes]
  );

  // Cohort Hub Messages
  const cohortMessages = useMemo<CohortMessageItem[]>(() => {
    const combined = [...localCohortMessages, ...cloudCohortMessages];
    const dedup = new Map<string, CohortMessageItem>();
    for (const msg of combined) {
      dedup.set(msg.id, msg);
    }
    const list = Array.from(dedup.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return list.length > 0 ? list : STARTER_COHORT_MESSAGES;
  }, [cloudCohortMessages, localCohortMessages]);

  const postCohortMessage = useCallback(
    async (
      input: NewCohortMessageInput
    ): Promise<{ mode: 'cloud' | 'local'; id?: string; error?: string }> => {
      const uid = activeUserIdRef.current;
      const body = input.body.trim().slice(0, 1000);
      const authorName = (
        input.authorName.trim() ||
        profileRef.current.displayName ||
        'CIT-U Student'
      ).slice(0, 48);
      const flightInfo = (input.flightInfo ?? '').trim().slice(0, 80);
      if (!body) return { mode: 'local', error: 'Message cannot be empty.' };

      const id = makeUuid();
      const createdAt = new Date().toISOString();

      if (uid && supabase && isSupabaseConfigured) {
        const optimistic: CohortMessageItem = {
          id,
          authorId: uid,
          authorName,
          tag: input.tag,
          body,
          flightInfo,
          createdAt,
          isLocalOnly: false,
        };
        const nextCloud = [optimistic, ...cloudCohortMessagesRef.current];
        cloudCohortMessagesRef.current = nextCloud;
        setCloudCohortMessages(nextCloud);

        const { error } = await supabase.from('w27_cohort_messages').insert({
          id,
          author_id: uid,
          author_name: authorName,
          tag: input.tag,
          body,
          flight_info: flightInfo || null,
        });
        if (error) {
          const rollbackCloud = cloudCohortMessagesRef.current.filter((m) => m.id !== id);
          cloudCohortMessagesRef.current = rollbackCloud;
          setCloudCohortMessages(rollbackCloud);

          const nextLocal = [{ ...optimistic, isLocalOnly: true }, ...localCohortMessagesRef.current];
          localCohortMessagesRef.current = nextLocal;
          setLocalCohortMessages(nextLocal);
          if (hydratedUserIdRef.current === uid) {
            writeUserJson(uid, 'local_cohort_messages', nextLocal);
          }
          return { mode: 'local', id, error: error.message };
        }
        return { mode: 'cloud', id };
      }

      const localMsg: CohortMessageItem = {
        id,
        authorId: uid ?? activeVoterId,
        authorName,
        tag: input.tag,
        body,
        flightInfo,
        createdAt,
        isLocalOnly: true,
      };
      const nextLocal = [localMsg, ...localCohortMessagesRef.current];
      localCohortMessagesRef.current = nextLocal;
      setLocalCohortMessages(nextLocal);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'local_cohort_messages', nextLocal);
      }
      return { mode: 'local', id };
    },
    [activeVoterId]
  );

  const deleteCohortMessage = useCallback(async (id: string) => {
    const uid = activeUserIdRef.current;
    const localTarget = localCohortMessagesRef.current.find((m) => m.id === id);
    const cloudTarget = cloudCohortMessagesRef.current.find((m) => m.id === id);

    // Enforce author-only deletion for cloud messages
    if (cloudTarget && (!uid || cloudTarget.authorId !== uid)) {
      return;
    }

    if (localTarget) {
      const nextLocal = localCohortMessagesRef.current.filter((m) => m.id !== id);
      localCohortMessagesRef.current = nextLocal;
      setLocalCohortMessages(nextLocal);
      if (uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'local_cohort_messages', nextLocal);
      }
    }

    if (cloudTarget && uid && supabase && isSupabaseConfigured) {
      const nextCloud = cloudCohortMessagesRef.current.filter((m) => m.id !== id);
      cloudCohortMessagesRef.current = nextCloud;
      setCloudCohortMessages(nextCloud);
      await supabase
        .from('w27_cohort_messages')
        .delete()
        .eq('id', id)
        .eq('author_id', uid);
    }
  }, []);

  // Pack C: 12-Student Group Splits (Trip Splitwise) actions — strict bounds & tamper-proof RPC settle
  const addGroupSplit = useCallback((input: NewGroupSplitInput): string => {
    const uid = activeUserIdRef.current;
    const epoch = sessionEpochRef.current;
    const title = input.title.trim().slice(0, 120);
    const amountJpy = clampAmountJpy(input.amountJpy);
    if (!title || amountJpy <= 0) return '';

    const fallbackName = (
      profileRef.current.displayName ||
      user?.email?.split('@')[0] ||
      'Student'
    ).slice(0, 80);
    const paidByName = (input.paidByName?.trim() || fallbackName).slice(0, 80);
    const participants = dedupeNames(input.participants ?? [], paidByName);
    const spentDate = (input.spentDate?.trim() || new Date().toISOString().slice(0, 10)).slice(
      0,
      20
    );
    const notes = (input.notes ?? '').trim().slice(0, 500);

    const id = makeUuid();
    const createdAt = new Date().toISOString();
    const isCloudTarget =
      Boolean(uid && supabase && isSupabaseConfigured) &&
      groupSplitsSyncModeRef.current === 'cloud';

    const newItem: GroupSplitItem = {
      id,
      createdBy: uid,
      title,
      paidByName,
      amountJpy,
      participants,
      spentDate,
      notes,
      isSettled: false,
      createdAt,
      isLocalOnly: !isCloudTarget,
    };

    const nextList = [newItem, ...groupSplitsRef.current];
    groupSplitsRef.current = nextList;
    setGroupSplits(nextList);
    if (!isCloudTarget && uid && hydratedUserIdRef.current === uid) {
      writeUserJson(uid, 'group_splits_local', nextList);
    }

    if (isCloudTarget && uid && supabase) {
      const client = supabase;
      void Promise.resolve(
        client.from('w27_group_splits').insert({
          id: newItem.id,
          created_by: uid,
          title: newItem.title,
          paid_by_name: newItem.paidByName,
          amount_jpy: newItem.amountJpy,
          participants: newItem.participants,
          spent_date: newItem.spentDate || null,
          notes: newItem.notes || null,
          is_settled: false,
        })
      )
        .then(({ error, status }) => {
          if (!error || !isCurrentSession(uid, epoch)) return;
          if (isMissingTableError(error, status)) {
            setGroupSplitsSyncMode('local_preview');
            const updated = groupSplitsRef.current.map((s) =>
              s.id === newItem.id ? { ...s, isLocalOnly: true } : s
            );
            groupSplitsRef.current = updated;
            setGroupSplits(updated);
            writeUserJson(uid, 'group_splits_local', updated);
          }
        })
        .catch(() => {
          // Preserve local optimistic copy on network drop
        });
    }

    return id;
  }, [isCurrentSession, user?.email]);

  const toggleGroupSplitSettled = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const existing = groupSplitsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const nextSettled = !existing.isSettled;
      const isCloudTarget =
        Boolean(uid && supabase && isSupabaseConfigured) &&
        groupSplitsSyncModeRef.current === 'cloud';

      const nextList = groupSplitsRef.current.map((item) =>
        item.id === id ? { ...item, isSettled: nextSettled } : item
      );
      groupSplitsRef.current = nextList;
      setGroupSplits(nextList);
      if (!isCloudTarget && uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'group_splits_local', nextList);
      }

      if (isCloudTarget && uid && supabase) {
        const client = supabase;
        const loose = asLooseClient();
        void (async () => {
          try {
            // Prefer tamper-proof 004 RPC (updates ONLY is_settled, settled_by, settled_at)
            if (loose) {
              const rpcRes = await loose.rpc('w27_set_group_split_settled', {
                p_split_id: id,
                p_settled: nextSettled,
              });
              if (!rpcRes.error) return;
              if (!isMissingRpcError(rpcRes.error, rpcRes.status)) {
                if (isMissingTableError(rpcRes.error, rpcRes.status) && isCurrentSession(uid, epoch)) {
                  setGroupSplitsSyncMode('local_preview');
                  writeUserJson(uid, 'group_splits_local', groupSplitsRef.current);
                }
                return;
              }
            }

            // Pre-004 fallback when w27_set_group_split_settled RPC is not installed yet
            const { error, status } = await client
              .from('w27_group_splits')
              .update({ is_settled: nextSettled })
              .eq('id', id);
            if (error && isMissingTableError(error, status) && isCurrentSession(uid, epoch)) {
              setGroupSplitsSyncMode('local_preview');
              writeUserJson(uid, 'group_splits_local', groupSplitsRef.current);
            }
          } catch {
            // Preserve optimistic toggle on network drop
          }
        })();
      }
    },
    [isCurrentSession]
  );

  const deleteGroupSplit = useCallback(
    (id: string) => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      const target = groupSplitsRef.current.find((item) => item.id === id);
      if (!target) return;

      // Enforce strict creator-only deletion for cloud splits
      if (!target.isLocalOnly && (!uid || target.createdBy !== uid)) {
        return;
      }

      const isCloudTarget =
        Boolean(uid && supabase && isSupabaseConfigured) &&
        groupSplitsSyncModeRef.current === 'cloud' &&
        !target.isLocalOnly;

      const nextList = groupSplitsRef.current.filter((item) => item.id !== id);
      groupSplitsRef.current = nextList;
      setGroupSplits(nextList);
      if (!isCloudTarget && uid && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'group_splits_local', nextList);
      }

      if (isCloudTarget && uid && supabase) {
        const client = supabase;
        void Promise.resolve(
          client.from('w27_group_splits').delete().eq('id', id).eq('created_by', uid)
        )
          .then(({ error, status }) => {
            if (!error || !isCurrentSession(uid, epoch)) return;
            if (isMissingTableError(error, status)) {
              setGroupSplitsSyncMode('local_preview');
              writeUserJson(uid, 'group_splits_local', groupSplitsRef.current);
            }
          })
          .catch(() => {
            // Preserve deletion cleanly on network drop
          });
      }
    },
    [isCurrentSession]
  );

  // Pack C: Live "Where's the Group?" Map Check-In Beacons
  const groupCheckins = useMemo<GroupCheckInItem[]>(() => {
    return rawGroupCheckins
      .filter((item) => {
        const expMs = Date.parse(item.expiresAt);
        return Number.isFinite(expMs) && expMs > checkinNowMs;
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [checkinNowMs, rawGroupCheckins]);

  const myCheckin = useMemo<GroupCheckInItem | null>(() => {
    if (!user) return null;
    return groupCheckins.find((item) => item.userId === user.id) ?? null;
  }, [groupCheckins, user]);

  const setMyCheckin = useCallback(
    async (input: SetCheckInInput): Promise<void> => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      if (!uid) return;
      const nodeId = input.nodeId.trim().slice(0, 40);
      if (!nodeId) return;

      const displayName = (
        input.displayName?.trim() ||
        profileRef.current.displayName ||
        user?.email?.split('@')[0] ||
        'Student'
      ).slice(0, 80);
      const note = (input.note ?? '').trim().slice(0, 120);
      const openToJoin = input.openToJoin ?? true;
      // Cap TTL strictly to <= 12 hours matching DB chk_w27_checkins_max_ttl
      const durationMs = Math.max(5, Math.min(720, input.durationMinutes ?? 120)) * 60_000;
      const nowMs = Date.now();
      const maxExpMs = nowMs + 12 * 60 * 60_000;
      const parsedExplicit = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
      const targetExpMs =
        Number.isFinite(parsedExplicit) && parsedExplicit > nowMs
          ? Math.min(parsedExplicit, maxExpMs)
          : nowMs + durationMs;
      const expiresAt = new Date(targetExpMs).toISOString();
      const updatedAt = new Date(nowMs).toISOString();

      const isCloudTarget =
        Boolean(supabase && isSupabaseConfigured) && checkinsSyncModeRef.current === 'cloud';

      const nextCheckin: GroupCheckInItem = {
        userId: uid,
        displayName,
        nodeId,
        note,
        openToJoin,
        expiresAt,
        updatedAt,
        isLocalOnly: !isCloudTarget,
      };

      setCheckinNowMs(nowMs);
      setRawGroupCheckins((prev) => {
        const next = [
          nextCheckin,
          ...prev.filter((c) => c.userId !== uid && Date.parse(c.expiresAt) > nowMs),
        ];
        if (!isCloudTarget && hydratedUserIdRef.current === uid) {
          writeUserJson(uid, 'checkins_local', next);
        }
        return next;
      });

      if (isCloudTarget && supabase) {
        try {
          const { error, status } = await supabase.from('w27_checkins').upsert(
            {
              user_id: uid,
              display_name: displayName,
              node_id: nodeId,
              note: note || null,
              open_to_join: openToJoin,
              expires_at: expiresAt,
              updated_at: updatedAt,
            },
            { onConflict: 'user_id' }
          );
          if (error && isMissingTableError(error, status) && isCurrentSession(uid, epoch)) {
            setCheckinsSyncMode('local_preview');
            setRawGroupCheckins((prev) => {
              const updated = prev.map((c) =>
                c.userId === uid ? { ...c, isLocalOnly: true } : c
              );
              writeUserJson(uid, 'checkins_local', updated);
              return updated;
            });
          }
        } catch {
          if (!isCurrentSession(uid, epoch)) return;
          setCheckinsSyncMode('local_preview');
          setRawGroupCheckins((prev) => {
            const updated = prev.map((c) =>
              c.userId === uid ? { ...c, isLocalOnly: true } : c
            );
            writeUserJson(uid, 'checkins_local', updated);
            return updated;
          });
        }
      }
    },
    [isCurrentSession, user?.email]
  );

  const clearMyCheckin = useCallback(async (): Promise<void> => {
    const uid = activeUserIdRef.current;
    const epoch = sessionEpochRef.current;
    if (!uid) return;
    const isCloudTarget =
      Boolean(supabase && isSupabaseConfigured) && checkinsSyncModeRef.current === 'cloud';

    setRawGroupCheckins((prev) => {
      const next = prev.filter((c) => c.userId !== uid);
      if (!isCloudTarget && hydratedUserIdRef.current === uid) {
        writeUserJson(uid, 'checkins_local', next);
      }
      return next;
    });

    if (isCloudTarget && supabase) {
      try {
        const { error, status } = await supabase.from('w27_checkins').delete().eq('user_id', uid);
        if (error && isMissingTableError(error, status) && isCurrentSession(uid, epoch)) {
          setCheckinsSyncMode('local_preview');
          setRawGroupCheckins((prev) => {
            writeUserJson(uid, 'checkins_local', prev);
            return prev;
          });
        }
      } catch {
        if (isCurrentSession(uid, epoch)) setCheckinsSyncMode('local_preview');
      }
    }
  }, [isCurrentSession]);

  // Singularity Privacy Vault API 1: Live server + device privacy integrity self-test
  const runPrivacyIntegrityAudit = useCallback(async (): Promise<PrivacyAuditReport> => {
    const uid = activeUserIdRef.current;
    const email = user?.email ?? null;
    const deviceStorage = auditLocalStorageIsolation(uid);
    const nowIso = new Date().toISOString();

    const emptyForeign = {
      profiles: 0,
      checklist: 0,
      packing: 0,
      expenses: 0,
      day_notes: 0,
      private_state: 0,
      memberships: 0,
    };
    const emptyOwn = {
      profile: 0,
      checklist: 0,
      packing: 0,
      expenses: 0,
      day_notes: 0,
      private_state: 0,
      active_checkin: 0,
    };

    if (!uid || !isSupabaseConfigured || !supabase) {
      return {
        checkedAt: nowIso,
        authenticated: Boolean(uid),
        isGroupMember: false,
        userId: uid,
        userEmail: email,
        migration004Active: false,
        databaseIsolationOk: false,
        foreignRowsVisibleTotal: 0,
        foreignRowsVisible: emptyForeign,
        ownRowCounts: emptyOwn,
        deviceStorage,
        privateVaultCloudMode: privateVaultCloudModeRef.current,
      };
    }

    const loose = asLooseClient();
    if (loose) {
      try {
        const rpcRes = await loose.rpc('w27_privacy_audit');
        if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
          const d = rpcRes.data as Record<string, unknown>;
          const fv = (d.foreign_rows_visible ?? {}) as Record<string, unknown>;
          const oc = (d.own_row_counts ?? {}) as Record<string, unknown>;
          const foreignRowsVisible = {
            profiles: Number(fv.profiles ?? 0),
            checklist: Number(fv.checklist ?? 0),
            packing: Number(fv.packing ?? 0),
            expenses: Number(fv.expenses ?? 0),
            day_notes: Number(fv.day_notes ?? 0),
            private_state: Number(fv.private_state ?? 0),
            memberships: Number(fv.memberships ?? 0),
          };
          const foreignRowsVisibleTotal = Object.values(foreignRowsVisible).reduce(
            (sum, n) => sum + (Number.isFinite(n) ? n : 0),
            0
          );
          const isGroupMember = Boolean(d.is_group_member);
          const migration004Active = Boolean(d.migration_004_active);
          if (migration004Active && privateVaultCloudModeRef.current !== 'cloud') {
            privateVaultCloudModeRef.current = 'cloud';
            setPrivateVaultCloudMode('cloud');
          }
          return {
            checkedAt: typeof d.checked_at === 'string' ? d.checked_at : nowIso,
            authenticated: Boolean(d.authenticated ?? true),
            isGroupMember,
            userId: typeof d.user_id === 'string' ? d.user_id : uid,
            userEmail: email,
            migration004Active,
            databaseIsolationOk: isGroupMember && foreignRowsVisibleTotal === 0,
            foreignRowsVisibleTotal,
            foreignRowsVisible,
            ownRowCounts: {
              profile: Number(oc.profile ?? 0),
              checklist: Number(oc.checklist ?? 0),
              packing: Number(oc.packing ?? 0),
              expenses: Number(oc.expenses ?? 0),
              day_notes: Number(oc.day_notes ?? 0),
              private_state: Number(oc.private_state ?? 0),
              active_checkin: Number(oc.active_checkin ?? 0),
            },
            deviceStorage,
            privateVaultCloudMode: migration004Active ? 'cloud' : privateVaultCloudModeRef.current,
          };
        }
      } catch {
        // Fall through cleanly to pre-004 direct RLS verification
      }
    }

    // Graceful pre-004 fallback: verify live RLS via direct SELECT queries
    try {
      const [memberRes, pRes, cRes, pkRes, eRes, dRes, mRes] = await Promise.all([
        supabase.rpc('w27_is_group_member'),
        supabase.from('w27_profiles').select('id'),
        supabase.from('w27_checklist_items').select('user_id'),
        supabase.from('w27_packing_items').select('user_id'),
        supabase.from('w27_expenses').select('user_id'),
        supabase.from('w27_day_notes').select('user_id'),
        supabase.from('w27_memberships').select('user_id'),
      ]);

      const foreignRowsVisible = {
        profiles: (pRes.data ?? []).filter((r) => r.id !== uid).length,
        checklist: (cRes.data ?? []).filter((r) => r.user_id !== uid).length,
        packing: (pkRes.data ?? []).filter((r) => r.user_id !== uid).length,
        expenses: (eRes.data ?? []).filter((r) => r.user_id !== uid).length,
        day_notes: (dRes.data ?? []).filter((r) => r.user_id !== uid).length,
        private_state: 0,
        memberships: (mRes.data ?? []).filter((r) => r.user_id !== uid).length,
      };
      const foreignRowsVisibleTotal = Object.values(foreignRowsVisible).reduce((a, b) => a + b, 0);
      const isGroupMember = Boolean(memberRes.data);

      return {
        checkedAt: nowIso,
        authenticated: true,
        isGroupMember,
        userId: uid,
        userEmail: email,
        migration004Active: false,
        databaseIsolationOk: isGroupMember && foreignRowsVisibleTotal === 0,
        foreignRowsVisibleTotal,
        foreignRowsVisible,
        ownRowCounts: {
          profile: (pRes.data ?? []).filter((r) => r.id === uid).length,
          checklist: (cRes.data ?? []).filter((r) => r.user_id === uid).length,
          packing: (pkRes.data ?? []).filter((r) => r.user_id === uid).length,
          expenses: (eRes.data ?? []).filter((r) => r.user_id === uid).length,
          day_notes: (dRes.data ?? []).filter((r) => r.user_id === uid).length,
          private_state: 0,
          active_checkin: rawGroupCheckins.filter((c) => c.userId === uid).length,
        },
        deviceStorage,
        privateVaultCloudMode: privateVaultCloudModeRef.current,
      };
    } catch {
      return {
        checkedAt: nowIso,
        authenticated: true,
        isGroupMember: false,
        userId: uid,
        userEmail: email,
        migration004Active: false,
        databaseIsolationOk: false,
        foreignRowsVisibleTotal: 0,
        foreignRowsVisible: emptyForeign,
        ownRowCounts: emptyOwn,
        deviceStorage,
        privateVaultCloudMode: privateVaultCloudModeRef.current,
      };
    }
  }, [rawGroupCheckins, user?.email]);

  // Singularity Privacy Vault API 2: Export personal JSON backup
  const exportMyPersonalData = useCallback((): { filename: string; recordCount: number } => {
    const uid = activeUserIdRef.current ?? '';
    const vault = uid ? collectUserVaultSnapshot(uid) : {};
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `kansai27-personal-backup-${dateStamp}.json`;

    const payload = {
      schema: 'kansai27-personal-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: profileRef.current,
      checklist: serializeChecklistCompact(checklistRef.current),
      packingItems: packingItemsRef.current,
      expenses: expensesRef.current,
      dayNotes: dayNotesRef.current,
      journalEntries: journalEntriesRef.current,
      fxRate: fxRateRef.current,
      includeUsj: includeUsjRef.current,
      vault,
    };

    const recordCount =
      expensesRef.current.length +
      dayNotesRef.current.length +
      journalEntriesRef.current.length +
      checklistRef.current.filter((c) => c.isDone).length +
      packingItemsRef.current.length +
      Object.keys(vault).length;

    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Ignore headless/restricted download failure cleanly
    }

    return { filename, recordCount };
  }, []);

  // Singularity Privacy Vault API 3: Validate, sanitize, strip foreign IDs, and restore personal JSON backup
  const importMyPersonalData = useCallback(
    async (rawJson: string): Promise<{ ok: boolean; summary: string; error?: string }> => {
      const uid = activeUserIdRef.current;
      const epoch = sessionEpochRef.current;
      if (!uid) {
        return { ok: false, summary: '', error: 'Please sign in before restoring a backup.' };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        return {
          ok: false,
          summary: '',
          error: 'That file is not valid JSON. Choose a Kansai ’27 JSON backup file.',
        };
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, summary: '', error: 'Backup file format is invalid.' };
      }

      const data = parsed as Record<string, unknown>;
      if (data.schema && data.schema !== 'kansai27-personal-backup') {
        return {
          ok: false,
          summary: '',
          error: 'Unrecognized backup file. Export a fresh backup from Account → Privacy & Data.',
        };
      }

      const summaryParts: string[] = [];

      // 1. Profile (sanitized, bounded)
      let restoredProfile = profileRef.current;
      if (data.profile && typeof data.profile === 'object' && !Array.isArray(data.profile)) {
        const p = data.profile as Record<string, unknown>;
        restoredProfile = {
          displayName:
            (typeof p.displayName === 'string' && p.displayName.trim().slice(0, 80)) ||
            profileRef.current.displayName,
          university:
            (typeof p.university === 'string' && p.university.trim().slice(0, 80)) ||
            profileRef.current.university,
          avatarColor:
            (typeof p.avatarColor === 'string' && p.avatarColor.trim().slice(0, 24)) || '#141413',
          arrivalFlight:
            typeof p.arrivalFlight === 'string' ? p.arrivalFlight.trim().slice(0, 24) : '',
          arrivalTime:
            (typeof p.arrivalTime === 'string' && p.arrivalTime.trim().slice(0, 12)) || '15:30',
          departureFlight:
            typeof p.departureFlight === 'string' ? p.departureFlight.trim().slice(0, 24) : '',
          departureTime:
            (typeof p.departureTime === 'string' && p.departureTime.trim().slice(0, 12)) || '16:45',
        };
        profileRef.current = restoredProfile;
        setProfile(restoredProfile);
        writePrivateCacheDirect(uid, 'profile', restoredProfile);
      }

      // 2. Checklist
      let restoredChecklist = checklistRef.current;
      if (data.checklist && typeof data.checklist === 'object' && !Array.isArray(data.checklist)) {
        const map = data.checklist as Record<string, { isDone?: unknown; notes?: unknown }>;
        restoredChecklist = PRE_DEPARTURE_CHECKLIST.map((seed) => {
          const entry = map[seed.itemKey];
          return {
            ...seed,
            isDone: Boolean(entry?.isDone),
            notes: typeof entry?.notes === 'string' ? entry.notes.slice(0, 1000) : '',
          };
        });
        checklistRef.current = restoredChecklist;
        setChecklist(restoredChecklist);
        writePrivateCacheDirect(uid, 'checklist', serializeChecklistCompact(restoredChecklist));
        summaryParts.push(`${restoredChecklist.filter((c) => c.isDone).length} completed tasks`);
      }

      // 3. Packing Items (strip foreign UUIDs -> assign fresh UUIDs for custom items)
      let restoredPacking: PackingItem[] | null = null;
      if (Array.isArray(data.packingItems)) {
        const cleaned: PackingItem[] = [];
        const seedIds = new Set(DEFAULT_PACKING_ITEMS.map((s) => s.id));
        for (const raw of data.packingItems.slice(0, 200)) {
          if (!raw || typeof raw !== 'object') continue;
          const r = raw as Record<string, unknown>;
          const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
          if (!title) continue;
          const rawId = typeof r.id === 'string' ? r.id : '';
          cleaned.push({
            id: seedIds.has(rawId) ? rawId : makeUuid(),
            title,
            category: normalizePackingCategory(String(r.category ?? 'Extras')),
            weightG: clampWeightG(r.weightG ?? 0),
            bag: r.bag === 'carry-on' ? 'carry-on' : 'check-in',
            isPacked: Boolean(r.isPacked),
            isEssential: Boolean(r.isEssential),
            note: typeof r.note === 'string' ? r.note.trim().slice(0, 240) : undefined,
          });
        }
        if (cleaned.length > 0) {
          restoredPacking = cleaned;
          packingItemsRef.current = cleaned;
          setPackingItems(cleaned);
          writePrivateCacheDirect(uid, 'packing', cleaned);
          writePrivateCacheDirect(uid, 'packing_bag_map', serializePackingBagMap(cleaned));
          summaryParts.push(`${cleaned.length} packing items`);
        }
      }

      // 4. Expenses (fresh UUIDs, strictly clamped)
      let restoredExpenses: ExpenseItem[] | null = null;
      if (Array.isArray(data.expenses)) {
        const cleaned: ExpenseItem[] = [];
        for (const raw of data.expenses.slice(0, 300)) {
          if (!raw || typeof raw !== 'object') continue;
          const r = raw as Record<string, unknown>;
          const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
          const amountJpy = clampAmountJpy(r.amountJpy);
          if (!title || amountJpy <= 0) continue;
          cleaned.push({
            id: makeUuid(),
            title,
            category: normalizeExpenseCategory(String(r.category ?? 'Food & Meals')),
            amountJpy,
            fxRate: clampFxRate(r.fxRate ?? fxRateRef.current),
            spentDate:
              typeof r.spentDate === 'string' && r.spentDate.trim()
                ? r.spentDate.trim().slice(0, 20)
                : '2027-01-17',
            paymentMethod: normalizePaymentMethod(String(r.paymentMethod ?? 'Cash')),
            notes: typeof r.notes === 'string' ? r.notes.trim().slice(0, 500) : '',
            createdAt:
              typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
          });
        }
        restoredExpenses = cleaned;
        expensesRef.current = cleaned;
        setExpenses(cleaned);
        writePrivateCacheDirect(uid, 'expenses', cleaned);
        summaryParts.push(`${cleaned.length} expenses`);
      }

      // 5. Day Notes (fresh UUIDs, bounded)
      let restoredNotes: DayNoteItem[] | null = null;
      if (Array.isArray(data.dayNotes)) {
        const cleaned: DayNoteItem[] = [];
        for (const raw of data.dayNotes.slice(0, 200)) {
          if (!raw || typeof raw !== 'object') continue;
          const r = raw as Record<string, unknown>;
          const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
          if (!title) continue;
          cleaned.push({
            id: makeUuid(),
            tripDay:
              typeof r.tripDay === 'string' && r.tripDay.trim()
                ? r.tripDay.trim().slice(0, 20)
                : '2027-01-17',
            title,
            timeSlot: typeof r.timeSlot === 'string' ? r.timeSlot.trim().slice(0, 40) : '',
            location: typeof r.location === 'string' ? r.location.trim().slice(0, 120) : '',
            notes: typeof r.notes === 'string' ? r.notes.trim().slice(0, 2000) : '',
            createdAt:
              typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
          });
        }
        restoredNotes = cleaned;
        dayNotesRef.current = cleaned;
        setDayNotes(cleaned);
        writePrivateCacheDirect(uid, 'day_notes', cleaned);
        summaryParts.push(`${cleaned.length} day notes`);
      }

      // 6. Vault slices + journal + FX + USJ
      const sanitizedVault: Record<string, unknown> = {};
      if (data.vault && typeof data.vault === 'object' && !Array.isArray(data.vault)) {
        const rawVault = data.vault as Record<string, unknown>;
        for (const slice of CLOUD_SYNCED_VAULT_SLICES) {
          if (Object.prototype.hasOwnProperty.call(rawVault, slice)) {
            sanitizedVault[slice] = rawVault[slice];
          }
        }
      }
      if (Array.isArray(data.journalEntries)) {
        const cleanedJournal = (data.journalEntries as Record<string, unknown>[])
          .slice(0, 20)
          .filter(
            (j) => j && typeof j.dateIso === 'string' && typeof j.text === 'string' && j.text.trim()
          )
          .map((j) => ({
            dateIso: String(j.dateIso).slice(0, 20),
            dayNumber: Math.max(1, Math.min(13, Math.round(Number(j.dayNumber) || 1))),
            text: String(j.text).trim().slice(0, 4000),
            updatedAt:
              typeof j.updatedAt === 'string' ? j.updatedAt : new Date().toISOString(),
            viaVoice: Boolean(j.viaVoice),
          }));
        journalEntriesRef.current = cleanedJournal;
        setJournalEntries(cleanedJournal);
        sanitizedVault.journal_entries = cleanedJournal;
        summaryParts.push(`${cleanedJournal.length} journal recaps`);
      }
      if (typeof data.fxRate === 'number') {
        const nextFx = clampFxRate(data.fxRate);
        fxRateRef.current = nextFx;
        setFxRateState(nextFx);
        sanitizedVault.fx_rate = nextFx;
      }
      if (typeof data.includeUsj === 'boolean') {
        includeUsjRef.current = data.includeUsj;
        setIncludeUsjState(data.includeUsj);
        sanitizedVault.include_usj = data.includeUsj;
      }
      if (Object.keys(sanitizedVault).length > 0) {
        applyUserVaultSnapshot(uid, sanitizedVault);
      }
      emitVaultHydrated(uid);

      // Sync restored personal items strictly under current user.id in cloud
      if (supabase && isSupabaseConfigured && isCurrentSession(uid, epoch)) {
        const client = supabase;
        await runCloudWrite(
          async () => {
            await client.from('w27_profiles').upsert({
              id: uid,
              display_name: restoredProfile.displayName,
              university: restoredProfile.university,
              avatar_color: restoredProfile.avatarColor,
              arrival_flight: restoredProfile.arrivalFlight || null,
              arrival_time: restoredProfile.arrivalTime || null,
              departure_flight: restoredProfile.departureFlight || null,
              departure_time: restoredProfile.departureTime || null,
              updated_at: new Date().toISOString(),
            });

            await client.from('w27_checklist_items').upsert(
              restoredChecklist.map((item) => ({
                user_id: uid,
                item_key: item.itemKey,
                title: item.title,
                category: item.category,
                due_date: item.dueDateIso,
                is_done: item.isDone,
                notes: item.notes || null,
                updated_at: new Date().toISOString(),
              })),
              { onConflict: 'user_id,item_key' }
            );

            if (restoredExpenses && restoredExpenses.length > 0) {
              await client.from('w27_expenses').delete().eq('user_id', uid);
              await client.from('w27_expenses').insert(
                restoredExpenses.map((e) => ({
                  id: e.id,
                  user_id: uid,
                  title: e.title,
                  category: e.category,
                  amount_jpy: e.amountJpy,
                  fx_rate: e.fxRate,
                  spent_date: e.spentDate,
                  payment_method: e.paymentMethod,
                  notes: e.notes || null,
                }))
              );
            }

            if (restoredNotes && restoredNotes.length > 0) {
              await client.from('w27_day_notes').delete().eq('user_id', uid);
              await client.from('w27_day_notes').insert(
                restoredNotes.map((n) => ({
                  id: n.id,
                  user_id: uid,
                  trip_day: n.tripDay,
                  title: n.title,
                  time_slot: n.timeSlot || null,
                  location: n.location || null,
                  notes: n.notes || null,
                }))
              );
            }

            if (restoredPacking && restoredPacking.length > 0) {
              const uuidRegex =
                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
              const customCloudRows = restoredPacking
                .filter((item) => uuidRegex.test(item.id))
                .map((item) => ({
                  id: item.id,
                  user_id: uid,
                  title: item.title,
                  category: item.category,
                  weight_g: item.weightG,
                  is_packed: item.isPacked,
                  is_essential: item.isEssential,
                }));
              if (customCloudRows.length > 0) {
                await client.from('w27_packing_items').delete().eq('user_id', uid);
                await client.from('w27_packing_items').insert(customCloudRows);
              }
            }

            await pushPrivateVaultSnapshot(uid, epoch);
            return { error: null };
          },
          { userId: uid, epoch }
        );
      }

      return {
        ok: true,
        summary:
          summaryParts.length > 0
            ? `Restored ${summaryParts.join(', ')}.`
            : 'Backup restored to your account.',
      };
    },
    [isCurrentSession, pushPrivateVaultSnapshot, runCloudWrite]
  );

  // Singularity Privacy Vault API 4: Instant local device cache wipe (for shared/lab computers)
  const wipeLocalDeviceCache = useCallback((): { removedKeys: number } => {
    const removedKeys = purgeAllPersonalDeviceData();
    const uid = activeUserIdRef.current;
    const currentUser = user;

    if (uid && currentUser) {
      sessionEpochRef.current += 1;
      const epoch = sessionEpochRef.current;
      resetAllInMemoryState(buildDefaultProfileForUser(currentUser));
      emitVaultHydrated(uid);
      void syncUserCloudData(currentUser, epoch);
      void fetchPublicCohortData(uid, epoch);
      void fetchPackCMultiplayer(currentUser, epoch);
    } else {
      resetAllInMemoryState();
      emitVaultHydrated(null);
    }

    return { removedKeys };
  }, [fetchPackCMultiplayer, fetchPublicCohortData, resetAllInMemoryState, syncUserCloudData, user]);

  // Singularity Privacy Vault API 5: Safe personal right-to-erasure (cloud + local, keeps membership & name)
  const wipeMyCloudPersonalData = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const uid = activeUserIdRef.current;
    const epoch = sessionEpochRef.current;
    if (!uid) return { ok: false, error: 'You must be signed in.' };

    const keptProfile: ProfileState = {
      ...DEFAULT_PROFILE,
      displayName: profileRef.current.displayName,
      university: profileRef.current.university,
      avatarColor: profileRef.current.avatarColor,
    };

    if (supabase && isSupabaseConfigured) {
      const client = supabase;
      const loose = asLooseClient();
      try {
        let usedRpc = false;
        if (loose) {
          const rpcRes = await loose.rpc('w27_wipe_my_personal_data');
          if (!rpcRes.error) {
            usedRpc = true;
          } else if (!isMissingRpcError(rpcRes.error, rpcRes.status)) {
            return {
              ok: false,
              error: rpcRes.error.message || 'Could not reset your cloud data right now.',
            };
          }
        }

        if (!usedRpc) {
          // Graceful pre-004 fallback: delete caller's personal rows per table
          await Promise.all([
            client.from('w27_checklist_items').delete().eq('user_id', uid),
            client.from('w27_packing_items').delete().eq('user_id', uid),
            client.from('w27_expenses').delete().eq('user_id', uid),
            client.from('w27_day_notes').delete().eq('user_id', uid),
            Promise.resolve(client.from('w27_checkins').delete().eq('user_id', uid)).catch(() => null),
            client
              .from('w27_profiles')
              .update({
                arrival_flight: null,
                arrival_time: null,
                departure_flight: null,
                departure_time: null,
                updated_at: new Date().toISOString(),
              })
              .eq('id', uid),
          ]);
        }
      } catch {
        return { ok: false, error: 'Could not reach the server to reset your cloud data.' };
      }
    }

    if (!isCurrentSession(uid, epoch)) return { ok: false, error: 'Session changed.' };

    purgeUserLocalData(uid);

    // Reset personal state cleanly while keeping group messages/poll/splits intact
    profileRef.current = keptProfile;
    setProfile(keptProfile);
    writePrivateCacheDirect(uid, 'profile', keptProfile);

    const cleanChecklist = makeSeedChecklist();
    checklistRef.current = cleanChecklist;
    setChecklist(cleanChecklist);

    const cleanPacking = makeSeedPacking();
    packingItemsRef.current = cleanPacking;
    setPackingItems(cleanPacking);

    expensesRef.current = [];
    setExpenses([]);

    dayNotesRef.current = [];
    setDayNotes([]);

    journalEntriesRef.current = [];
    setJournalEntries([]);

    fxRateRef.current = PROGRAM_INFO.defaultFxRate;
    setFxRateState(PROGRAM_INFO.defaultFxRate);

    includeUsjRef.current = false;
    setIncludeUsjState(false);

    setRawGroupCheckins((prev) => prev.filter((c) => c.userId !== uid));
    emitVaultHydrated(uid);

    return { ok: true };
  }, [isCurrentSession]);

  const openAssistant = useCallback(
    (prefillPrompt?: string, intent?: AssistantIntent) => {
      if (typeof prefillPrompt === 'string' && prefillPrompt.trim()) {
        setAssistantPrefill(prefillPrompt.trim());
      }
      if (intent) {
        setAssistantIntent(intent);
      } else {
        setAssistantIntent('default');
      }
      setAssistantOpen(true);
    },
    []
  );

  const closeAssistant = useCallback(() => {
    setAssistantOpen(false);
  }, []);

  const clearAssistantPrefill = useCallback(() => {
    setAssistantPrefill(null);
  }, []);

  const clearAssistantIntent = useCallback(() => {
    setAssistantIntent(null);
  }, []);

  const value = useMemo<TripStoreValue>(
    () => ({
      user,
      authLoading,
      profile,
      syncStatus,
      isCloudEnabled: isSupabaseConfigured,
      authModalOpen,
      authNotice,
      clearAuthNotice: () => setAuthNotice(null),
      openAuthModal: () => setAuthModalOpen(true),
      closeAuthModal: () => {
        setAuthModalOpen(false);
        setAuthNotice(null);
      },
      signInWithPassword,
      signUpWithPassword,
      signInWithMagicLink,
      signOut,
      updateProfile,
      theme,
      toggleTheme,
      checklist,
      toggleChecklistItem,
      setChecklistItemDone,
      updateChecklistNote,
      packingItems,
      togglePackingItem,
      togglePackingEssential,
      addPackingItem,
      deletePackingItem,
      resetPackingItems,
      expenses,
      fxRate,
      setFxRate,
      liveFxRate,
      liveFxUpdatedAt,
      liveFxLoading,
      refreshLiveFx,
      includeUsj,
      setIncludeUsj,
      addExpense,
      deleteExpense,
      liveWeather,
      refreshLiveWeather,
      isOffline,
      activeDayId,
      setActiveDayId,
      commandPaletteOpen,
      openCommandPalette: () => setCommandPaletteOpen(true),
      closeCommandPalette: () => setCommandPaletteOpen(false),
      printSheetOpen,
      openPrintSheet: () => setPrintSheetOpen(true),
      closePrintSheet: () => setPrintSheetOpen(false),
      flywireDrawerOpen,
      openFlywireDrawer: () => setFlywireDrawerOpen(true),
      closeFlywireDrawer: () => setFlywireDrawerOpen(false),
      assistantOpen,
      assistantPrefill,
      assistantIntent,
      openAssistant,
      closeAssistant,
      clearAssistantPrefill,
      clearAssistantIntent,
      simulatedOsakaDay,
      setSimulatedOsakaDay,
      getMeHomeOpen,
      openGetMeHome: () => setGetMeHomeOpen(true),
      closeGetMeHome: () => setGetMeHomeOpen(false),
      checkpointDeckOpen,
      openCheckpointDeck: () => setCheckpointDeckOpen(true),
      closeCheckpointDeck: () => setCheckpointDeckOpen(false),
      reportModalOpen,
      openReportModal: () => setReportModalOpen(true),
      closeReportModal: () => setReportModalOpen(false),
      presentationCoachOpen,
      openPresentationCoach: () => setPresentationCoachOpen(true),
      closePresentationCoach: () => setPresentationCoachOpen(false),
      journalEntries,
      saveJournalEntry,
      deleteJournalEntry,
      dayNotes,
      addDayNote,
      deleteDayNote,
      pollVotes,
      myVoteOption,
      voterId: activeVoterId,
      pollLoading,
      castPollVote,
      cohortMessages,
      cohortLoading,
      postCohortMessage,
      deleteCohortMessage,
      groupSplits,
      groupSplitsSyncMode,
      addGroupSplit,
      toggleGroupSplitSettled,
      deleteGroupSplit,
      groupCheckins,
      myCheckin,
      checkinsSyncMode,
      setMyCheckin,
      clearMyCheckin,
      privateVaultCloudMode,
      runPrivacyIntegrityAudit,
      exportMyPersonalData,
      importMyPersonalData,
      wipeLocalDeviceCache,
      wipeMyCloudPersonalData,
    }),
    [
      activeVoterId,
      activeDayId,
      addDayNote,
      addExpense,
      addGroupSplit,
      addPackingItem,
      assistantIntent,
      assistantOpen,
      assistantPrefill,
      authLoading,
      authModalOpen,
      authNotice,
      castPollVote,
      checkinsSyncMode,
      checklist,
      checkpointDeckOpen,
      clearAssistantIntent,
      clearAssistantPrefill,
      clearMyCheckin,
      closeAssistant,
      cohortLoading,
      cohortMessages,
      commandPaletteOpen,
      dayNotes,
      deleteCohortMessage,
      deleteDayNote,
      deleteExpense,
      deleteGroupSplit,
      deleteJournalEntry,
      deletePackingItem,
      expenses,
      exportMyPersonalData,
      flywireDrawerOpen,
      fxRate,
      getMeHomeOpen,
      groupCheckins,
      groupSplits,
      groupSplitsSyncMode,
      importMyPersonalData,
      includeUsj,
      isOffline,
      journalEntries,
      liveFxLoading,
      liveFxRate,
      liveFxUpdatedAt,
      liveWeather,
      myCheckin,
      myVoteOption,
      openAssistant,
      packingItems,
      pollLoading,
      pollVotes,
      postCohortMessage,
      presentationCoachOpen,
      printSheetOpen,
      privateVaultCloudMode,
      profile,
      refreshLiveFx,
      refreshLiveWeather,
      reportModalOpen,
      resetPackingItems,
      runPrivacyIntegrityAudit,
      saveJournalEntry,
      setChecklistItemDone,
      setMyCheckin,
      simulatedOsakaDay,
      setFxRate,
      setIncludeUsj,
      signInWithMagicLink,
      signInWithPassword,
      signOut,
      signUpWithPassword,
      syncStatus,
      theme,
      toggleChecklistItem,
      toggleGroupSplitSettled,
      togglePackingEssential,
      togglePackingItem,
      toggleTheme,
      updateChecklistNote,
      updateProfile,
      user,
      wipeLocalDeviceCache,
      wipeMyCloudPersonalData,
    ]
  );

  return React.createElement(TripStoreContext.Provider, { value }, children);
}

export function useTripStore(): TripStoreValue {
  const ctx = useContext(TripStoreContext);
  if (!ctx) {
    throw new Error('useTripStore must be used inside <TripStoreProvider>');
  }
  return ctx;
}
