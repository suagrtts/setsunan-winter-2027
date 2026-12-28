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

export type { GroupSplitItem } from './settleUp';
export type MultiplayerSyncMode = 'cloud' | 'local_preview';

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

function getLocalSplitsKey(userId: string): string {
  return `w27_group_splits_local_v1_${userId}`;
}

function getLocalCheckinsKey(userId: string): string {
  return `w27_checkins_local_v1_${userId}`;
}

function dedupeNames(names: string[], fallbackName: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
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

const STORAGE_KEYS = {
  theme: 'kansai27_theme',
  profile: 'kansai27_profile',
  checklist: 'kansai27_checklist',
  packing: 'kansai27_packing',
  packingBagMap: 'kansai27_packing_bag_map',
  expenses: 'kansai27_expenses',
  fxRate: 'kansai27_fx_rate',
  fxManual: 'kansai27_fx_manual',
  includeUsj: 'kansai27_include_usj',
  dayNotes: 'kansai27_day_notes',
  pollVotes: 'kansai27_poll_votes',
  localCohortMessages: 'kansai27_local_cohort_messages',
} as const;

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

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private mode failures
  }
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

const SEED_CHECKLIST: ChecklistStateItem[] = PRE_DEPARTURE_CHECKLIST.map((item) => ({
  ...item,
  isDone: false,
  notes: '',
}));

const SEED_PACKING: PackingItem[] = DEFAULT_PACKING_ITEMS.map((item) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  weightG: item.weightG,
  bag: item.bag,
  isPacked: false,
  isEssential: item.isEssential,
  note: item.note,
}));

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
}

const TripStoreContext = createContext<TripStoreValue | null>(null);

export function TripStoreProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.theme);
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

  const [profile, setProfile] = useState<ProfileState>(() => ({
    ...DEFAULT_PROFILE,
    ...readJson<Partial<ProfileState>>(STORAGE_KEYS.profile, {}),
  }));

  const [checklist, setChecklist] = useState<ChecklistStateItem[]>(() => {
    const saved = readJson<Record<string, { isDone: boolean; notes: string }>>(
      STORAGE_KEYS.checklist,
      {}
    );
    return SEED_CHECKLIST.map((item) => ({
      ...item,
      isDone: Boolean(saved[item.itemKey]?.isDone),
      notes: saved[item.itemKey]?.notes ?? '',
    }));
  });

  const [packingItems, setPackingItems] = useState<PackingItem[]>(() => {
    const saved = readJson<PackingItem[] | null>(STORAGE_KEYS.packing, null);
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return SEED_PACKING;
  });

  const [expenses, setExpenses] = useState<ExpenseItem[]>(() =>
    readJson<ExpenseItem[]>(STORAGE_KEYS.expenses, [])
  );

  const [fxRate, setFxRateState] = useState<number>(() => {
    const saved = readJson<number>(STORAGE_KEYS.fxRate, PROGRAM_INFO.defaultFxRate);
    return Number.isFinite(saved) && saved > 0.1 && saved < 2 ? saved : PROGRAM_INFO.defaultFxRate;
  });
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

  const [includeUsj, setIncludeUsjState] = useState<boolean>(() =>
    readJson<boolean>(STORAGE_KEYS.includeUsj, false)
  );

  const [dayNotes, setDayNotes] = useState<DayNoteItem[]>(() =>
    readJson<DayNoteItem[]>(STORAGE_KEYS.dayNotes, [])
  );

  const [pollVotes, setPollVotes] = useState<PollVoteItem[]>(() =>
    readJson<PollVoteItem[]>(STORAGE_KEYS.pollVotes, [])
  );
  const [pollLoading, setPollLoading] = useState(false);

  const [cloudCohortMessages, setCloudCohortMessages] = useState<CohortMessageItem[]>([]);
  const [localCohortMessages, setLocalCohortMessages] = useState<CohortMessageItem[]>(() =>
    readJson<CohortMessageItem[]>(STORAGE_KEYS.localCohortMessages, [])
  );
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

  const guestVoterIdRef = useRef<string>(getOrCreateGuestVoterId());
  const activeVoterId = user?.id ?? guestVoterIdRef.current;

  // Synchronous state mirrors to avoid React 18 batched-updater races during cloud writes
  const profileRef = useRef<ProfileState>(profile);
  profileRef.current = profile;
  const checklistRef = useRef<ChecklistStateItem[]>(checklist);
  checklistRef.current = checklist;
  const packingItemsRef = useRef<PackingItem[]>(packingItems);
  packingItemsRef.current = packingItems;
  const groupSplitsRef = useRef<GroupSplitItem[]>(groupSplits);
  groupSplitsRef.current = groupSplits;

  // Ref-counted cloud write & sync tracker with 8s safety watchdog so syncStatus NEVER hangs
  const pendingWritesRef = useRef(0);
  const hadWriteErrorRef = useRef(false);
  const syncWatchdogRef = useRef<number | null>(null);
  const lastSyncedUserIdRef = useRef<string | null>(null);

  const clearSyncWatchdog = useCallback(() => {
    if (syncWatchdogRef.current !== null) {
      window.clearTimeout(syncWatchdogRef.current);
      syncWatchdogRef.current = null;
    }
  }, []);

  const resetCloudSyncTracker = useCallback(() => {
    pendingWritesRef.current = 0;
    hadWriteErrorRef.current = false;
    lastSyncedUserIdRef.current = null;
    clearSyncWatchdog();
  }, [clearSyncWatchdog]);

  useEffect(() => {
    return () => {
      clearSyncWatchdog();
    };
  }, [clearSyncWatchdog]);

  const runCloudWrite = useCallback(
    async (
      task: () => PromiseLike<{ error?: unknown } | null | undefined> | Promise<void>
    ): Promise<void> => {
      pendingWritesRef.current += 1;
      setSyncStatus('syncing');

      clearSyncWatchdog();
      syncWatchdogRef.current = window.setTimeout(() => {
        if (pendingWritesRef.current > 0) {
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
    [clearSyncWatchdog]
  );

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Load per-user journal entries when user changes
  useEffect(() => {
    if (!user) {
      setJournalEntries([]);
      return;
    }
    const key = `w27_journal_entries_${user.id}`;
    const saved = readJson<JournalEntry[]>(key, []);
    setJournalEntries(Array.isArray(saved) ? saved : []);
  }, [user]);

  const saveJournalEntry = useCallback(
    (entry: Omit<JournalEntry, 'updatedAt'>) => {
      const cleanText = entry.text.trim();
      if (!cleanText) return;
      const updated: JournalEntry = {
        ...entry,
        text: cleanText,
        updatedAt: new Date().toISOString(),
      };
      setJournalEntries((prev) => {
        const next = [
          ...prev.filter((e) => e.dateIso !== entry.dateIso),
          updated,
        ].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
        if (user) {
          writeJson(`w27_journal_entries_${user.id}`, next);
        }
        return next;
      });
    },
    [user]
  );

  const deleteJournalEntry = useCallback(
    (dateIso: string) => {
      setJournalEntries((prev) => {
        const next = prev.filter((e) => e.dateIso !== dateIso);
        if (user) {
          writeJson(`w27_journal_entries_${user.id}`, next);
        }
        return next;
      });
    },
    [user]
  );

  // Persist local states cleanly
  useEffect(() => {
    writeJson(STORAGE_KEYS.profile, profile);
  }, [profile]);

  useEffect(() => {
    const compact: Record<string, { isDone: boolean; notes: string }> = {};
    for (const item of checklist) {
      compact[item.itemKey] = { isDone: item.isDone, notes: item.notes };
    }
    writeJson(STORAGE_KEYS.checklist, compact);
  }, [checklist]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.packing, packingItems);
    const bagMap: Record<string, PackingItem['bag']> = {};
    for (const item of packingItems) {
      bagMap[item.title] = item.bag;
    }
    writeJson(STORAGE_KEYS.packingBagMap, bagMap);
  }, [packingItems]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.expenses, expenses);
  }, [expenses]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.fxRate, fxRate);
  }, [fxRate]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.includeUsj, includeUsj);
  }, [includeUsj]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.dayNotes, dayNotes);
  }, [dayNotes]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.pollVotes, pollVotes);
  }, [pollVotes]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.localCohortMessages, localCohortMessages);
  }, [localCohortMessages]);

  // Fetch public cohort poll votes & messages + subscribe to Supabase Realtime
  const fetchPublicCohortData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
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
        setCloudCohortMessages(mappedMsgs);
      }
    } catch {
      // Gracefully continue with local state if cloud tables aren't live yet
    } finally {
      setPollLoading(false);
      setCohortLoading(false);
    }
  }, []);

  // Load personal data for an authenticated user (deduplicated + guarded by runCloudWrite watchdog)
  const syncUserCloudData = useCallback(
    async (signedInUser: User) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (lastSyncedUserIdRef.current === signedInUser.id) return;
      lastSyncedUserIdRef.current = signedInUser.id;
      const client = supabase;

      await runCloudWrite(async () => {
        // Ensure server-side group membership row exists for @cit.edu or invite-code users
        try {
          const pendingCode = window.localStorage.getItem('kansai27_pending_group_code') ?? '';
          const metaCode =
            typeof signedInUser.user_metadata?.invite_code === 'string'
              ? signedInUser.user_metadata.invite_code
              : '';
          const joinCode = (pendingCode || metaCode).trim().toUpperCase();
          await client.rpc('w27_join_group', { p_code: joinCode });
          if (pendingCode) window.localStorage.removeItem('kansai27_pending_group_code');
        } catch {
          // Non-fatal if already a member or code not supplied
        }

        const [profileRes, checkRes, packRes, expRes, noteRes] = await Promise.all([
          client.from('w27_profiles').select('*').eq('id', signedInUser.id).maybeSingle(),
          client.from('w27_checklist_items').select('*').eq('user_id', signedInUser.id),
          client
            .from('w27_packing_items')
            .select('*')
            .eq('user_id', signedInUser.id)
            .order('created_at', { ascending: true }),
          client
            .from('w27_expenses')
            .select('*')
            .eq('user_id', signedInUser.id)
            .order('created_at', { ascending: false }),
          client
            .from('w27_day_notes')
            .select('*')
            .eq('user_id', signedInUser.id)
            .order('created_at', { ascending: false }),
        ]);

        if (!profileRes.error && profileRes.data) {
          const p = profileRes.data;
          setProfile({
            displayName: p.display_name || signedInUser.email?.split('@')[0] || 'CIT-U Student',
            university: p.university || 'CIT-U',
            avatarColor: p.avatar_color || '#141413',
            arrivalFlight: p.arrival_flight ?? '',
            arrivalTime: p.arrival_time ?? '15:30',
            departureFlight: p.departure_flight ?? '',
            departureTime: p.departure_time ?? '16:45',
          });
        }

        if (!checkRes.error && checkRes.data && checkRes.data.length > 0) {
          const map = new Map(checkRes.data.map((row) => [row.item_key, row]));
          setChecklist(
            PRE_DEPARTURE_CHECKLIST.map((seed) => {
              const match = map.get(seed.itemKey);
              return {
                ...seed,
                isDone: match ? Boolean(match.is_done) : false,
                notes: match?.notes ?? '',
              };
            })
          );
        }

        if (!packRes.error && packRes.data && packRes.data.length > 0) {
          const bagMap = readJson<Record<string, PackingItem['bag']>>(
            STORAGE_KEYS.packingBagMap,
            {}
          );
          setPackingItems(
            packRes.data.map((row) => ({
              id: row.id,
              title: row.title,
              category: normalizePackingCategory(row.category),
              weightG: row.weight_g ?? 0,
              bag: inferBagFromSeed(row.title, row.category, bagMap),
              isPacked: Boolean(row.is_packed),
              isEssential: Boolean(row.is_essential),
              note: DEFAULT_PACKING_ITEMS.find((s) => s.title === row.title)?.note,
            }))
          );
        }

        if (!expRes.error && expRes.data) {
          setExpenses(
            expRes.data.map((row) => ({
              id: row.id,
              title: row.title,
              category: normalizeExpenseCategory(row.category),
              amountJpy: Number(row.amount_jpy ?? 0),
              fxRate: Number(row.fx_rate ?? PROGRAM_INFO.defaultFxRate),
              spentDate: row.spent_date ?? '2027-01-17',
              paymentMethod: normalizePaymentMethod(row.payment_method),
              notes: row.notes ?? '',
              createdAt: row.created_at,
            }))
          );
        }

        if (!noteRes.error && noteRes.data) {
          setDayNotes(
            noteRes.data.map((row) => ({
              id: row.id,
              tripDay: row.trip_day,
              title: row.title,
              timeSlot: row.time_slot ?? '',
              location: row.location ?? '',
              notes: row.notes ?? '',
              createdAt: row.created_at,
            }))
          );
        }

        const firstErr =
          profileRes.error ?? checkRes.error ?? packRes.error ?? expRes.error ?? noteRes.error;
        return firstErr ? { error: firstErr } : { error: null };
      });
    },
    [runCloudWrite]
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

  // Init auth session listener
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
        setUser(sessionUser);
        setAuthLoading(false);
        if (sessionUser) {
          void syncUserCloudData(sessionUser);
        } else {
          setSyncStatus('local');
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
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        setAuthNotice(null);
        void syncUserCloudData(nextUser);
      } else {
        resetCloudSyncTracker();
        setCloudCohortMessages([]);
        setPollVotes([]);
        setGroupSplits([]);
        setRawGroupCheckins([]);
        setJournalEntries([]);
        setSyncStatus('local');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [resetCloudSyncTracker, syncUserCloudData]);

  // Fetch group poll votes & board messages + subscribe to Realtime ONLY when signed in
  useEffect(() => {
    if (!user || !isSupabaseConfigured || !supabase) return;
    const client = supabase;

    void fetchPublicCohortData();

    const channel = client
      .channel('w27-cohort-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'w27_cohort_votes' },
        () => {
          void fetchPublicCohortData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'w27_cohort_messages' },
        () => {
          void fetchPublicCohortData();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [fetchPublicCohortData, user]);

  // Pack C: Fetch 12-Student Group Splits & Check-Ins + Realtime ONLY when signed in,
  // with silent zero-error fallback to per-user localStorage if 003 SQL migration isn't run yet.
  const fetchPackCMultiplayer = useCallback(
    async (
      signedInUser: User,
      opts?: { splitsOnly?: boolean; checkinsOnly?: boolean }
    ): Promise<{ splitsCloud: boolean; checkinsCloud: boolean }> => {
      if (!isSupabaseConfigured || !supabase) {
        if (!opts?.checkinsOnly) {
          setGroupSplitsSyncMode('local_preview');
          const savedSplits = readJson<GroupSplitItem[]>(getLocalSplitsKey(signedInUser.id), []);
          setGroupSplits(Array.isArray(savedSplits) ? savedSplits : []);
        }
        if (!opts?.splitsOnly) {
          setCheckinsSyncMode('local_preview');
          const savedCheckins = readJson<GroupCheckInItem[]>(
            getLocalCheckinsKey(signedInUser.id),
            []
          );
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

          if (res.error) {
            if (isMissingTableError(res.error, res.status)) {
              splitsCloud = false;
              setGroupSplitsSyncMode('local_preview');
              const localSaved = readJson<GroupSplitItem[]>(
                getLocalSplitsKey(signedInUser.id),
                []
              );
              setGroupSplits(Array.isArray(localSaved) ? localSaved : []);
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
            amountJpy: Number(row.amount_jpy ?? 0),
            participants: Array.isArray(row.participants) ? row.participants : [],
            spentDate: row.spent_date ?? row.created_at.slice(0, 10),
            notes: row.notes ?? '',
            isSettled: Boolean(row.is_settled),
            createdAt: row.created_at,
            isLocalOnly: false,
          }));
          setGroupSplits(mapped);
        } catch {
          splitsCloud = false;
          setGroupSplitsSyncMode('local_preview');
          const localSaved = readJson<GroupSplitItem[]>(getLocalSplitsKey(signedInUser.id), []);
          setGroupSplits(Array.isArray(localSaved) ? localSaved : []);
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

          if (res.error) {
            if (isMissingTableError(res.error, res.status)) {
              checkinsCloud = false;
              setCheckinsSyncMode('local_preview');
              const localSaved = readJson<GroupCheckInItem[]>(
                getLocalCheckinsKey(signedInUser.id),
                []
              );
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
          checkinsCloud = false;
          setCheckinsSyncMode('local_preview');
          const localSaved = readJson<GroupCheckInItem[]>(
            getLocalCheckinsKey(signedInUser.id),
            []
          );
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
    []
  );

  useEffect(() => {
    if (!user) {
      setGroupSplits([]);
      setRawGroupCheckins([]);
      return;
    }

    let cancelled = false;
    let activeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    const client = supabase;

    void fetchPackCMultiplayer(user).then(({ splitsCloud, checkinsCloud }) => {
      if (cancelled || !client || !isSupabaseConfigured) return;
      if (!splitsCloud && !checkinsCloud) return;

      let channel = client.channel('w27-packc-realtime');
      if (splitsCloud) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'w27_group_splits' },
          () => {
            void fetchPackCMultiplayer(user, { splitsOnly: true });
          }
        );
      }
      if (checkinsCloud) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'w27_checkins' },
          () => {
            void fetchPackCMultiplayer(user, { checkinsOnly: true });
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
  }, [fetchPackCMultiplayer, user]);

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
            display_name: displayName.trim() || normalizedEmail.split('@')[0],
            university: 'CIT-U',
            invite_code: normalizedCode || (isCitu ? 'WINTER2027' : undefined),
          },
        },
      });
      if (error) return { error: error.message };
      if (normalizedCode) {
        try {
          window.localStorage.setItem('kansai27_pending_group_code', normalizedCode);
        } catch {
          // ignore
        }
      }
      if (data.session) {
        try {
          await supabase.rpc('w27_join_group', { p_code: normalizedCode || '' });
          window.localStorage.removeItem('kansai27_pending_group_code');
        } catch {
          // Handled again inside syncUserCloudData
        }
      }
      if (displayName.trim()) {
        setProfile((prev) => ({ ...prev, displayName: displayName.trim() }));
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
    resetCloudSyncTracker();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Proceed with local cleanup even if network sign-out fails
      }
    }
    try {
      window.sessionStorage.removeItem('kansai27_assistant_chat_v1');
    } catch {
      // ignore
    }
    setUser(null);
    setAuthModalOpen(false);
    setAssistantOpen(false);
    setAssistantPrefill(null);
    setAssistantIntent(null);
    setSimulatedOsakaDay(null);
    setGetMeHomeOpen(false);
    setCheckpointDeckOpen(false);
    setReportModalOpen(false);
    setPresentationCoachOpen(false);
    setJournalEntries([]);
    setGroupSplits([]);
    setRawGroupCheckins([]);
    setCloudCohortMessages([]);
    setPollVotes([]);
    setSyncStatus('local');
  }, [resetCloudSyncTracker]);

  const updateProfile = useCallback(
    async (patch: Partial<ProfileState>) => {
      const merged: ProfileState = { ...profileRef.current, ...patch };
      profileRef.current = merged;
      setProfile(merged);
      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        await runCloudWrite(() =>
          client.from('w27_profiles').upsert({
            id: userId,
            display_name: merged.displayName,
            university: merged.university,
            avatar_color: merged.avatarColor,
            arrival_flight: merged.arrivalFlight || null,
            arrival_time: merged.arrivalTime || null,
            departure_flight: merged.departureFlight || null,
            departure_time: merged.departureTime || null,
            updated_at: new Date().toISOString(),
          })
        );
      }
    },
    [runCloudWrite, user]
  );

  // Checklist actions
  const toggleChecklistItem = useCallback(
    (itemKey: string) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, isDone: !existing.isDone };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      checklistRef.current = nextList;
      setChecklist(nextList);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_checklist_items').upsert(
            {
              user_id: userId,
              item_key: snapshot.itemKey,
              title: snapshot.title,
              category: snapshot.category,
              due_date: snapshot.dueDateIso,
              is_done: snapshot.isDone,
              notes: snapshot.notes || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,item_key' }
          )
        );
      }
    },
    [runCloudWrite, user]
  );

  const setChecklistItemDone = useCallback(
    (itemKey: string, isDone: boolean) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, isDone };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      checklistRef.current = nextList;
      setChecklist(nextList);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_checklist_items').upsert(
            {
              user_id: userId,
              item_key: snapshot.itemKey,
              title: snapshot.title,
              category: snapshot.category,
              due_date: snapshot.dueDateIso,
              is_done: snapshot.isDone,
              notes: snapshot.notes || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,item_key' }
          )
        );
      }
    },
    [runCloudWrite, user]
  );

  const updateChecklistNote = useCallback(
    (itemKey: string, note: string) => {
      const existing = checklistRef.current.find((item) => item.itemKey === itemKey);
      if (!existing) return;
      const snapshot: ChecklistStateItem = { ...existing, notes: note };
      const nextList = checklistRef.current.map((item) =>
        item.itemKey === itemKey ? snapshot : item
      );
      checklistRef.current = nextList;
      setChecklist(nextList);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_checklist_items').upsert(
            {
              user_id: userId,
              item_key: snapshot.itemKey,
              title: snapshot.title,
              category: snapshot.category,
              due_date: snapshot.dueDateIso,
              is_done: snapshot.isDone,
              notes: snapshot.notes || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,item_key' }
          )
        );
      }
    },
    [runCloudWrite, user]
  );

  // Packing actions
  const togglePackingItem = useCallback(
    (id: string) => {
      const existing = packingItemsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const snap: PackingItem = { ...existing, isPacked: !existing.isPacked };
      const nextList = packingItemsRef.current.map((item) => (item.id === id ? snap : item));
      packingItemsRef.current = nextList;
      setPackingItems(nextList);

      if (user && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          snap.id
        );
        if (isUuid) {
          const client = supabase;
          const userId = user.id;
          void runCloudWrite(() =>
            client
              .from('w27_packing_items')
              .update({ is_packed: snap.isPacked })
              .eq('id', snap.id)
              .eq('user_id', userId)
          );
        }
      }
    },
    [runCloudWrite, user]
  );

  const togglePackingEssential = useCallback(
    (id: string) => {
      const existing = packingItemsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const snap: PackingItem = { ...existing, isEssential: !existing.isEssential };
      const nextList = packingItemsRef.current.map((item) => (item.id === id ? snap : item));
      packingItemsRef.current = nextList;
      setPackingItems(nextList);

      if (user && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          snap.id
        );
        if (isUuid) {
          const client = supabase;
          const userId = user.id;
          void runCloudWrite(() =>
            client
              .from('w27_packing_items')
              .update({ is_essential: snap.isEssential })
              .eq('id', snap.id)
              .eq('user_id', userId)
          );
        }
      }
    },
    [runCloudWrite, user]
  );

  const addPackingItem = useCallback(
    (input: NewPackingInput): string => {
      const id = makeUuid();
      const newItem: PackingItem = {
        id,
        title: input.title.trim(),
        category: input.category,
        weightG: Math.max(0, Math.round(input.weightG || 0)),
        bag: input.bag,
        isPacked: false,
        isEssential: Boolean(input.isEssential),
        note: input.note?.trim() || undefined,
      };
      if (!newItem.title) return '';
      setPackingItems((prev) => [newItem, ...prev]);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_packing_items').insert({
            id: newItem.id,
            user_id: userId,
            title: newItem.title,
            category: newItem.category,
            weight_g: newItem.weightG,
            is_packed: false,
            is_essential: newItem.isEssential,
          })
        );
      }
      return id;
    },
    [runCloudWrite, user]
  );

  const deletePackingItem = useCallback(
    (id: string) => {
      setPackingItems((prev) => prev.filter((item) => item.id !== id));
      if (user && supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (isUuid) {
          const client = supabase;
          const userId = user.id;
          void runCloudWrite(() =>
            client.from('w27_packing_items').delete().eq('id', id).eq('user_id', userId)
          );
        }
      }
    },
    [runCloudWrite, user]
  );

  const resetPackingItems = useCallback(() => {
    setPackingItems(SEED_PACKING.map((item) => ({ ...item, isPacked: false })));
  }, []);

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
      if (data) {
        setLiveFxRate(data.rate);
        setLiveFxUpdatedAt(data.fetchedAt);
        const hasManual = readJson<boolean>(STORAGE_KEYS.fxManual, false);
        if (applyImmediately || !hasManual) {
          setFxRateState(data.rate);
          if (applyImmediately) writeJson(STORAGE_KEYS.fxManual, false);
        }
      }
    } finally {
      setLiveFxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;

    void fetchOsakaWeather(false).then((data) => {
      if (active && data) setLiveWeather(data);
    });

    void fetchLiveJpyToPhp(false).then((data) => {
      if (!active || !data) return;
      setLiveFxRate(data.rate);
      setLiveFxUpdatedAt(data.fetchedAt);
      const hasManual = readJson<boolean>(STORAGE_KEYS.fxManual, false);
      if (!hasManual) {
        setFxRateState(data.rate);
      }
    });

    return () => {
      active = false;
    };
  }, [user]);

  // Budget & Expense actions
  const setFxRate = useCallback((rate: number) => {
    if (Number.isFinite(rate) && rate > 0.05 && rate < 5) {
      setFxRateState(Number(rate.toFixed(4)));
      writeJson(STORAGE_KEYS.fxManual, true);
    }
  }, []);

  const setIncludeUsj = useCallback((include: boolean) => {
    setIncludeUsjState(include);
  }, []);

  const addExpense = useCallback(
    (input: NewExpenseInput): string => {
      const id = makeUuid();
      const createdAt = new Date().toISOString();
      const newExpense: ExpenseItem = {
        id,
        title: input.title.trim(),
        category: input.category,
        amountJpy: Math.max(0, Number(input.amountJpy) || 0),
        fxRate: input.fxRate ?? fxRate,
        spentDate: input.spentDate || '2027-01-17',
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() ?? '',
        createdAt,
      };
      if (!newExpense.title || newExpense.amountJpy <= 0) return '';

      setExpenses((prev) => [newExpense, ...prev]);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_expenses').insert({
            id: newExpense.id,
            user_id: userId,
            title: newExpense.title,
            category: newExpense.category,
            amount_jpy: newExpense.amountJpy,
            fx_rate: newExpense.fxRate,
            spent_date: newExpense.spentDate,
            payment_method: newExpense.paymentMethod,
            notes: newExpense.notes || null,
          })
        );
      }
      return id;
    },
    [fxRate, runCloudWrite, user]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      setExpenses((prev) => prev.filter((item) => item.id !== id));
      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_expenses').delete().eq('id', id).eq('user_id', userId)
        );
      }
    },
    [runCloudWrite, user]
  );

  // Day Notes actions
  const addDayNote = useCallback(
    (input: NewDayNoteInput): string => {
      const id = makeUuid();
      const createdAt = new Date().toISOString();
      const newNote: DayNoteItem = {
        id,
        tripDay: input.tripDay,
        title: input.title.trim(),
        timeSlot: input.timeSlot?.trim() ?? '',
        location: input.location?.trim() ?? '',
        notes: input.notes?.trim() ?? '',
        createdAt,
      };
      if (!newNote.title) return '';

      setDayNotes((prev) => [newNote, ...prev]);

      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_day_notes').insert({
            id: newNote.id,
            user_id: userId,
            trip_day: newNote.tripDay,
            title: newNote.title,
            time_slot: newNote.timeSlot || null,
            location: newNote.location || null,
            notes: newNote.notes || null,
          })
        );
      }
      return id;
    },
    [runCloudWrite, user]
  );

  const deleteDayNote = useCallback(
    (id: string) => {
      setDayNotes((prev) => prev.filter((item) => item.id !== id));
      if (user && supabase) {
        const client = supabase;
        const userId = user.id;
        void runCloudWrite(() =>
          client.from('w27_day_notes').delete().eq('id', id).eq('user_id', userId)
        );
      }
    },
    [runCloudWrite, user]
  );

  // Sunday Jan 24 Poll voting (works live for BOTH guests via guest_* ID and signed-in users!)
  const myVoteOption = useMemo<PollOptionKey | null>(() => {
    const found = pollVotes.find((v) => v.voterId === activeVoterId);
    return found ? found.optionKey : null;
  }, [activeVoterId, pollVotes]);

  const castPollVote = useCallback(
    async (optionKey: PollOptionKey, voterName?: string) => {
      const displayName = (voterName?.trim() || profile.displayName || 'CIT-U Student').slice(0, 40);
      const existing = pollVotes.find((v) => v.voterId === activeVoterId);
      const isTogglingOff = existing?.optionKey === optionKey;

      // Optimistic local update
      if (isTogglingOff) {
        setPollVotes((prev) => prev.filter((v) => v.voterId !== activeVoterId));
      } else {
        const nextVote: PollVoteItem = {
          id: existing?.id ?? makeUuid(),
          pollKey: JAN24_POLL_KEY,
          optionKey,
          voterId: activeVoterId,
          voterName: displayName,
          createdAt: new Date().toISOString(),
        };
        setPollVotes((prev) => [
          ...prev.filter((v) => v.voterId !== activeVoterId),
          nextVote,
        ]);
      }

      if (!isSupabaseConfigured || !supabase) return;

      try {
        if (isTogglingOff) {
          await supabase
            .from('w27_cohort_votes')
            .delete()
            .eq('poll_key', JAN24_POLL_KEY)
            .eq('voter_id', activeVoterId);
        } else {
          await supabase.from('w27_cohort_votes').upsert(
            {
              poll_key: JAN24_POLL_KEY,
              option_key: optionKey,
              voter_id: activeVoterId,
              voter_name: displayName,
            },
            { onConflict: 'poll_key,voter_id' }
          );
        }
      } catch {
        // Optimistic local vote still preserved cleanly
      }
    },
    [activeVoterId, pollVotes, profile.displayName]
  );

  // Cohort Hub Messages (cloud live when signed in, local-only draft when guest to respect strict RLS!)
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
      const body = input.body.trim();
      const authorName = (input.authorName.trim() || profile.displayName || 'CIT-U Student').slice(
        0,
        48
      );
      const flightInfo = (input.flightInfo ?? '').trim().slice(0, 80);
      if (!body) return { mode: 'local', error: 'Message cannot be empty.' };

      const id = makeUuid();
      const createdAt = new Date().toISOString();

      // Per RLS contract: only authenticated users insert into w27_cohort_messages
      if (user && supabase && isSupabaseConfigured) {
        const optimistic: CohortMessageItem = {
          id,
          authorId: user.id,
          authorName,
          tag: input.tag,
          body,
          flightInfo,
          createdAt,
          isLocalOnly: false,
        };
        setCloudCohortMessages((prev) => [optimistic, ...prev]);

        const { error } = await supabase.from('w27_cohort_messages').insert({
          id,
          author_id: user.id,
          author_name: authorName,
          tag: input.tag,
          body,
          flight_info: flightInfo || null,
        });
        if (error) {
          // Keep as local fallback instead of losing the user's message
          setCloudCohortMessages((prev) => prev.filter((m) => m.id !== id));
          setLocalCohortMessages((prev) => [{ ...optimistic, isLocalOnly: true }, ...prev]);
          return { mode: 'local', id, error: error.message };
        }
        return { mode: 'cloud', id };
      }

      // Guest mode: save locally without firing an unauthenticated 403 insert
      const localMsg: CohortMessageItem = {
        id,
        authorId: activeVoterId,
        authorName,
        tag: input.tag,
        body,
        flightInfo,
        createdAt,
        isLocalOnly: true,
      };
      setLocalCohortMessages((prev) => [localMsg, ...prev]);
      return { mode: 'local', id };
    },
    [activeVoterId, profile.displayName, user]
  );

  const deleteCohortMessage = useCallback(
    async (id: string) => {
      setLocalCohortMessages((prev) => prev.filter((m) => m.id !== id));
      setCloudCohortMessages((prev) => prev.filter((m) => m.id !== id));
      if (user && supabase && isSupabaseConfigured) {
        await supabase
          .from('w27_cohort_messages')
          .delete()
          .eq('id', id)
          .eq('author_id', user.id);
      }
    },
    [user]
  );

  // Pack C: 12-Student Group Splits (Trip Splitwise) actions
  const addGroupSplit = useCallback(
    (input: NewGroupSplitInput): string => {
      const title = input.title.trim().slice(0, 120);
      const amountJpy = Math.round((Number(input.amountJpy) || 0) * 100) / 100;
      if (!title || !Number.isFinite(amountJpy) || amountJpy <= 0) return '';

      const fallbackName = (profile.displayName || user?.email?.split('@')[0] || 'Student').slice(
        0,
        80
      );
      const paidByName = (input.paidByName?.trim() || fallbackName).slice(0, 80);
      const participants = dedupeNames(input.participants ?? [], paidByName);
      const spentDate = (input.spentDate?.trim() || new Date().toISOString().slice(0, 10)).slice(
        0,
        20
      );
      const notes = (input.notes ?? '').trim().slice(0, 240);

      const id = makeUuid();
      const createdAt = new Date().toISOString();
      const isCloudTarget =
        Boolean(user && supabase && isSupabaseConfigured) &&
        groupSplitsSyncModeRef.current === 'cloud';

      const newItem: GroupSplitItem = {
        id,
        createdBy: user?.id ?? null,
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

      setGroupSplits((prev) => {
        const next = [newItem, ...prev];
        if (!isCloudTarget && user) {
          writeJson(getLocalSplitsKey(user.id), next);
        }
        return next;
      });

      if (isCloudTarget && user && supabase) {
        const signedInUser = user;
        const client = supabase;
        void Promise.resolve(
          client.from('w27_group_splits').insert({
            id: newItem.id,
            created_by: signedInUser.id,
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
            if (!error) return;
            if (isMissingTableError(error, status)) {
              setGroupSplitsSyncMode('local_preview');
              setGroupSplits((prev) => {
                const updated = prev.map((s) =>
                  s.id === newItem.id ? { ...s, isLocalOnly: true } : s
                );
                writeJson(getLocalSplitsKey(signedInUser.id), updated);
                return updated;
              });
            }
          })
          .catch(() => {
            // Silently preserve local copy on network drop
          });
      }

      return id;
    },
    [profile.displayName, user]
  );

  const toggleGroupSplitSettled = useCallback(
    (id: string) => {
      const existing = groupSplitsRef.current.find((item) => item.id === id);
      if (!existing) return;
      const nextSettled = !existing.isSettled;
      const isCloudTarget =
        Boolean(user && supabase && isSupabaseConfigured) &&
        groupSplitsSyncModeRef.current === 'cloud';

      const nextList = groupSplitsRef.current.map((item) =>
        item.id === id ? { ...item, isSettled: nextSettled } : item
      );
      groupSplitsRef.current = nextList;
      setGroupSplits(nextList);
      if (!isCloudTarget && user) {
        writeJson(getLocalSplitsKey(user.id), nextList);
      }

      if (isCloudTarget && user && supabase) {
        const signedInUser = user;
        const client = supabase;
        void Promise.resolve(
          client.from('w27_group_splits').update({ is_settled: nextSettled }).eq('id', id)
        )
          .then(({ error, status }) => {
            if (!error) return;
            if (isMissingTableError(error, status)) {
              setGroupSplitsSyncMode('local_preview');
              setGroupSplits((prev) => {
                writeJson(getLocalSplitsKey(signedInUser.id), prev);
                return prev;
              });
            }
          })
          .catch(() => {
            // Silently preserve optimistic update on network drop
          });
      }
    },
    [user]
  );

  const deleteGroupSplit = useCallback(
    (id: string) => {
      const isCloudTarget =
        Boolean(user && supabase && isSupabaseConfigured) &&
        groupSplitsSyncModeRef.current === 'cloud';

      const nextList = groupSplitsRef.current.filter((item) => item.id !== id);
      groupSplitsRef.current = nextList;
      setGroupSplits(nextList);
      if (!isCloudTarget && user) {
        writeJson(getLocalSplitsKey(user.id), nextList);
      }

      if (isCloudTarget && user && supabase) {
        const signedInUser = user;
        const client = supabase;
        void Promise.resolve(client.from('w27_group_splits').delete().eq('id', id))
          .then(({ error, status }) => {
            if (!error) return;
            if (isMissingTableError(error, status)) {
              setGroupSplitsSyncMode('local_preview');
              setGroupSplits((prev) => {
                writeJson(getLocalSplitsKey(signedInUser.id), prev);
                return prev;
              });
            }
          })
          .catch(() => {
            // Silently preserve deletion on network drop
          });
      }
    },
    [user]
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
      if (!user) return;
      const nodeId = input.nodeId.trim().slice(0, 40);
      if (!nodeId) return;

      const displayName = (
        input.displayName?.trim() ||
        profile.displayName ||
        user.email?.split('@')[0] ||
        'Student'
      ).slice(0, 80);
      const note = (input.note ?? '').trim().slice(0, 120);
      const openToJoin = input.openToJoin ?? true;
      const durationMs = Math.max(5, Math.min(720, input.durationMinutes ?? 120)) * 60_000;
      const nowMs = Date.now();
      const parsedExplicit = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
      const expiresAt =
        Number.isFinite(parsedExplicit) && parsedExplicit > nowMs
          ? new Date(parsedExplicit).toISOString()
          : new Date(nowMs + durationMs).toISOString();
      const updatedAt = new Date(nowMs).toISOString();

      const isCloudTarget =
        Boolean(supabase && isSupabaseConfigured) && checkinsSyncModeRef.current === 'cloud';

      const nextCheckin: GroupCheckInItem = {
        userId: user.id,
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
          ...prev.filter((c) => c.userId !== user.id && Date.parse(c.expiresAt) > nowMs),
        ];
        if (!isCloudTarget) {
          writeJson(getLocalCheckinsKey(user.id), next);
        }
        return next;
      });

      if (isCloudTarget && supabase) {
        try {
          const { error, status } = await supabase.from('w27_checkins').upsert(
            {
              user_id: user.id,
              display_name: displayName,
              node_id: nodeId,
              note: note || null,
              open_to_join: openToJoin,
              expires_at: expiresAt,
              updated_at: updatedAt,
            },
            { onConflict: 'user_id' }
          );
          if (error && isMissingTableError(error, status)) {
            setCheckinsSyncMode('local_preview');
            setRawGroupCheckins((prev) => {
              const updated = prev.map((c) =>
                c.userId === user.id ? { ...c, isLocalOnly: true } : c
              );
              writeJson(getLocalCheckinsKey(user.id), updated);
              return updated;
            });
          }
        } catch {
          setCheckinsSyncMode('local_preview');
          setRawGroupCheckins((prev) => {
            const updated = prev.map((c) =>
              c.userId === user.id ? { ...c, isLocalOnly: true } : c
            );
            writeJson(getLocalCheckinsKey(user.id), updated);
            return updated;
          });
        }
      }
    },
    [profile.displayName, user]
  );

  const clearMyCheckin = useCallback(async (): Promise<void> => {
    if (!user) return;
    const isCloudTarget =
      Boolean(supabase && isSupabaseConfigured) && checkinsSyncModeRef.current === 'cloud';

    setRawGroupCheckins((prev) => {
      const next = prev.filter((c) => c.userId !== user.id);
      if (!isCloudTarget) {
        writeJson(getLocalCheckinsKey(user.id), next);
      }
      return next;
    });

    if (isCloudTarget && supabase) {
      try {
        const { error, status } = await supabase.from('w27_checkins').delete().eq('user_id', user.id);
        if (error && isMissingTableError(error, status)) {
          setCheckinsSyncMode('local_preview');
          setRawGroupCheckins((prev) => {
            writeJson(getLocalCheckinsKey(user.id), prev);
            return prev;
          });
        }
      } catch {
        setCheckinsSyncMode('local_preview');
      }
    }
  }, [user]);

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
      flywireDrawerOpen,
      fxRate,
      getMeHomeOpen,
      groupCheckins,
      groupSplits,
      groupSplitsSyncMode,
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
      profile,
      refreshLiveFx,
      refreshLiveWeather,
      reportModalOpen,
      resetPackingItems,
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
