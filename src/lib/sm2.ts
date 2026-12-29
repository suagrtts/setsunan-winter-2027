import type { PhraseEntry } from '../data/tripData';
import { readUserJson, removeUserKey, writeUserJson } from './userStorage';

export type Sm2Grade = 'again' | 'good' | 'easy';

export interface Sm2CardState {
  cardId: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  lastReviewedAt: string;
}

export type Sm2CardStore = Record<string, Sm2CardState>;

export interface StudyStreakState {
  streakDays: number;
  lastStudyDate: string | null; // YYYY-MM-DD local date
  reviewedToday: number;
  reviewedTodayDate: string; // YYYY-MM-DD local date
}

export interface StudyPhraseCard {
  id: string;
  category: PhraseEntry['category'] | 'Class & Intro';
  english: string;
  japanese: string;
  kana: string;
  romaji: string;
  contextNote: string;
}

const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Curated 8-card Setsunan Orientation & Classroom mini-deck
 * for the Jan 8 Pre-Survey, Prof. Kamada & Fujimoto classes, and Japanese student buddies.
 */
export const SETSUNAN_CLASS_DECK: StudyPhraseCard[] = [
  {
    id: 'class_self_intro',
    category: 'Class & Intro',
    english: 'Nice to meet you. I am a student from CIT-U in Cebu.',
    japanese: 'はじめまして。セブのCIT大学から来た学生です。',
    kana: 'はじめまして。せぶ の しーあいてぃー だいがく から きた がくせい です。',
    romaji: 'Hajimemashite. Sebu no CIT Daigaku kara kita gakusei desu.',
    contextNote: 'Use on Day 2 Orientation & Welcome Party when introducing yourself.',
  },
  {
    id: 'class_repeat_slowly',
    category: 'Class & Intro',
    english: 'Could you please say that again slowly?',
    japanese: 'すみません、もう少しゆっくりお願いします。',
    kana: 'すみません、もう すこし ゆっくり おねがいします。',
    romaji: 'Sumimasen, mou sukoshi yukkuri onegaishimasu.',
    contextNote: 'Essential in Prof. Kamada & Fujimoto classes when instructions go fast.',
  },
  {
    id: 'class_word_meaning',
    category: 'Class & Intro',
    english: 'What does this word mean?',
    japanese: 'この言葉はどういう意味ですか？',
    kana: 'この ことば は どういう いみ ですか？',
    romaji: 'Kono kotoba wa dou iu imi desu ka?',
    contextNote: 'Point to a word on the board or handout during Japanese Classes 1–9.',
  },
  {
    id: 'class_ask_question',
    category: 'Class & Intro',
    english: 'Excuse me, may I ask a question?',
    japanese: 'すみません、質問してもいいですか？',
    kana: 'すみません、しつもん しても いいですか？',
    romaji: 'Sumimasen, shitsumon shitemo ii desu ka?',
    contextNote: 'Polite classroom phrasing before asking your teacher or group buddy.',
  },
  {
    id: 'class_thank_you',
    category: 'Class & Intro',
    english: 'Thank you very much for today’s class!',
    japanese: '今日の授業、ありがとうございました！',
    kana: 'きょう の じゅぎょう、ありがとう ございました！',
    romaji: 'Kyou no jugyou, arigatou gozaimashita!',
    contextNote: 'Say to Prof. Kamada or Prof. Fujimoto as you wrap up at 12:30 PM.',
  },
  {
    id: 'class_take_photo',
    category: 'Class & Intro',
    english: 'Can we take a photo together?',
    japanese: '一緒に写真を撮ってもいいですか？',
    kana: 'いっしょ に しゃしん を とっても いいですか？',
    romaji: 'Issho ni shashin wo tottemo ii desu ka?',
    contextNote: 'Great during Welcome Party, Takoyaki Party, Uji, and Awaji Island.',
  },
  {
    id: 'class_exchange_line',
    category: 'Class & Intro',
    english: 'Do you use LINE? Let’s exchange accounts!',
    japanese: 'LINEやっていますか？交換しましょう！',
    kana: 'らいん やって いますか？こうかん しましょう！',
    romaji: 'LINE yatte imasu ka? Koukan shimashou!',
    contextNote: 'Japanese university students primarily stay in touch via LINE.',
  },
  {
    id: 'class_see_tomorrow',
    category: 'Class & Intro',
    english: 'Great work today! See you tomorrow.',
    japanese: 'お疲れ様でした！また明日！',
    kana: 'おつかれさま でした！また あした！',
    romaji: 'Otsukaresama deshita! Mata ashita!',
    contextNote: 'Warm everyday farewell for classmates and Setsunan buddies.',
  },
];

export function getLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayKey(now: Date = new Date()): string {
  const prev = new Date(now.getTime() - ONE_DAY_MS);
  return getLocalDateKey(prev);
}

export function loadSm2Store(userId: string | null): Sm2CardStore {
  const parsed = readUserJson<unknown>(userId, 'sm2_cards', {});
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: Sm2CardStore = {};
  for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const v = val as Partial<Sm2CardState>;
    if (
      typeof v.easeFactor === 'number' &&
      typeof v.intervalDays === 'number' &&
      typeof v.repetitions === 'number' &&
      typeof v.dueAt === 'string' &&
      typeof v.lastReviewedAt === 'string'
    ) {
      out[key] = {
        cardId: typeof v.cardId === 'string' ? v.cardId : key,
        easeFactor: v.easeFactor,
        intervalDays: v.intervalDays,
        repetitions: v.repetitions,
        dueAt: v.dueAt,
        lastReviewedAt: v.lastReviewedAt,
      };
    }
  }
  return out;
}

export function saveSm2Store(userId: string | null, store: Sm2CardStore): void {
  writeUserJson(userId, 'sm2_cards', store);
}

export function resetSm2Store(userId: string | null): void {
  removeUserKey(userId, 'sm2_cards');
}

export function loadStudyStreak(
  userId: string | null,
  now: Date = new Date()
): StudyStreakState {
  const today = getLocalDateKey(now);
  const yesterday = getYesterdayKey(now);
  const fallback: StudyStreakState = {
    streakDays: 0,
    lastStudyDate: null,
    reviewedToday: 0,
    reviewedTodayDate: today,
  };
  const parsed = readUserJson<Partial<StudyStreakState> | null>(
    userId,
    'study_streak',
    null
  );
  if (!parsed || typeof parsed !== 'object') return fallback;

  const lastDate =
    typeof parsed.lastStudyDate === 'string' ? parsed.lastStudyDate : null;
  const rawStreak =
    typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
      ? Math.max(0, Math.round(parsed.streakDays))
      : 0;
  const isStreakStillAlive = lastDate === today || lastDate === yesterday;
  const reviewedToday =
    parsed.reviewedTodayDate === today && typeof parsed.reviewedToday === 'number'
      ? Math.max(0, Math.round(parsed.reviewedToday))
      : 0;
  return {
    streakDays: isStreakStillAlive ? rawStreak : 0,
    lastStudyDate: lastDate,
    reviewedToday,
    reviewedTodayDate: today,
  };
}

export function recordCardReview(
  userId: string | null,
  prev: StudyStreakState,
  now: Date = new Date()
): StudyStreakState {
  const today = getLocalDateKey(now);
  const yesterday = getYesterdayKey(now);

  let nextStreak = prev.streakDays;
  if (prev.lastStudyDate === today) {
    nextStreak = Math.max(1, prev.streakDays);
  } else if (prev.lastStudyDate === yesterday) {
    nextStreak = Math.max(1, prev.streakDays + 1);
  } else {
    nextStreak = 1;
  }

  const nextReviewedToday =
    prev.reviewedTodayDate === today ? prev.reviewedToday + 1 : 1;

  const next: StudyStreakState = {
    streakDays: nextStreak,
    lastStudyDate: today,
    reviewedToday: nextReviewedToday,
    reviewedTodayDate: today,
  };

  writeUserJson(userId, 'study_streak', next);
  return next;
}

/**
 * Backwards-compatible aliases (defaulting safely to null = isolated empty state).
 */
export function readSm2Store(userId: string | null = null): Sm2CardStore {
  return loadSm2Store(userId);
}

export function writeSm2Store(
  userId: string | null,
  store: Sm2CardStore
): void {
  saveSm2Store(userId, store);
}

export function readStudyStreak(
  userId: string | null = null,
  now: Date = new Date()
): StudyStreakState {
  return loadStudyStreak(userId, now);
}

export function recordStudyReview(
  userId: string | null,
  prev: StudyStreakState,
  now: Date = new Date()
): StudyStreakState {
  return recordCardReview(userId, prev, now);
}

/**
 * Pure SM-2 spaced repetition calculation.
 * Maps 3 friendly student buttons (`again`, `good`, `easy`) to standard SM-2 quality (1, 4, 5).
 */
export function computeNextSm2State(
  cardId: string,
  prev: Sm2CardState | undefined,
  grade: Sm2Grade,
  now: Date = new Date()
): Sm2CardState {
  const prevEase = prev?.easeFactor ?? 2.5;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevReps = prev?.repetitions ?? 0;

  const quality = grade === 'again' ? 1 : grade === 'good' ? 4 : 5;

  let easeFactor =
    prevEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  easeFactor = Number(easeFactor.toFixed(2));

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let dueMs = now.getTime();

  if (grade === 'again') {
    repetitions = 0;
    intervalDays = 0;
    dueMs = now.getTime() + TEN_MINUTES_MS;
  } else if (grade === 'good') {
    if (prevReps === 0) {
      intervalDays = 1;
    } else if (prevReps === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(prevInterval * easeFactor));
    }
    repetitions = prevReps + 1;
    dueMs = now.getTime() + intervalDays * ONE_DAY_MS;
  } else {
    // easy
    if (prevReps === 0) {
      intervalDays = 4;
    } else if (prevReps === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(4, Math.round(prevInterval * easeFactor * 1.3));
    }
    repetitions = prevReps + 1;
    dueMs = now.getTime() + intervalDays * ONE_DAY_MS;
  }

  return {
    cardId,
    easeFactor,
    intervalDays,
    repetitions,
    dueAt: new Date(dueMs).toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}

export function isCardDue(
  state: Sm2CardState | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!state) return true;
  const dueMs = new Date(state.dueAt).getTime();
  if (Number.isNaN(dueMs)) return true;
  return dueMs <= nowMs;
}

export function formatSm2IntervalPreview(
  prev: Sm2CardState | undefined,
  grade: Sm2Grade
): string {
  if (grade === 'again') return '10m';
  const next = computeNextSm2State(prev?.cardId ?? 'preview', prev, grade);
  if (next.intervalDays < 1) return '10m';
  if (next.intervalDays >= 30) {
    const months = Math.round(next.intervalDays / 30);
    return `${months}mo`;
  }
  return `${next.intervalDays}d`;
}

export function formatNextDueLabel(
  state: Sm2CardState | undefined,
  nowMs: number = Date.now()
): string {
  if (!state) return 'New card';
  const dueMs = new Date(state.dueAt).getTime();
  if (Number.isNaN(dueMs) || dueMs <= nowMs) return 'Due now';
  const diffMin = Math.max(1, Math.round((dueMs - nowMs) / 60000));
  if (diffMin < 60) return `In ${diffMin}m`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `In ${diffHours}h`;
  const diffDays = Math.round(diffHours / 24);
  return `In ${diffDays}d`;
}

export function countDueCards(
  cards: ReadonlyArray<{ id: string }>,
  store: Sm2CardStore,
  nowMs: number = Date.now()
): number {
  let count = 0;
  for (const card of cards) {
    if (isCardDue(store[card.id], nowMs)) count += 1;
  }
  return count;
}
