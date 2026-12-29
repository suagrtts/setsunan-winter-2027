import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useTripStore } from '../../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../../lib/userStorage';
import { buildTripAiContext } from '../../lib/tripAiContext';
import {
  streamTripAssistant,
  type AssistantAction,
} from '../../lib/tripAssistantApi';
import {
  AudioRecorderController,
  formatRecordingDuration,
  type RecordedWavResult,
} from '../../lib/audioRecorder';
import { useJapaneseSpeech } from '../toolkit/useJapaneseSpeech';
import { MessageContent } from '../assistant/MessageContent';

type CoachTab = 'script' | 'rehearse';
type TargetLengthMin = 1 | 2 | 3;

const HIGHLIGHT_TOPICS = [
  'Uji Matcha & Byodoin',
  'Wadaiko Drumming',
  'Awaji Island',
  'Takoyaki Party',
  'Osaka Castle',
  'Dotonbori Food',
  'Noe Dorm Life',
  'CIT-U Cebu Exchange',
] as const;

const OFFLINE_STARTER_SCRIPT = `みなさん、おはようございます。フィリピンのセブ、CIT-Uから来ました。
Minasan, ohayou gozaimasu. Firipin no Sebu, CIT-U kara kimashita.
(Good morning everyone. I came from CIT-U in Cebu, Philippines.)

摂南大学の冬のプログラムは、本当に楽しかったです。
Setsunan Daigaku no fuyu no puroguramu wa, hontou ni tanoshikatta desu.
(The Setsunan University Winter Program was truly fun.)

とくに、宇治の抹茶と和太鼓の体験がいちばんの思い出です。
Tokuni, Uji no matcha to wadaiko no taiken ga ichiban no omoide desu.
(Especially, Uji matcha and Wadaiko drumming are my favorite memories.)

たこ焼きパーティーも、めっちゃ美味しかったです！
Takoyaki paatii mo, meccha oishikatta desu!
(The Takoyaki Party was also super delicious!)

鎌田先生、藤本先生、そしてみなさん、本当にありがとうございました。
Kamada-sensei, Fujimoto-sensei, soshite minasan, hontou ni arigatou gozaimashita.
(Prof. Kamada, Prof. Fujimoto, and everyone, thank you very much.)`;

const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;

type ParsedCueLine = {
  kind: 'jp' | 'romaji' | 'english' | 'heading';
  text: string;
};

function parseScriptLines(rawScript: string): ParsedCueLine[] {
  const lines = rawScript.replace(/\r\n/g, '\n').split('\n');
  const out: ParsedCueLine[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (/^#{1,3}\s+/.test(trimmed)) {
      out.push({ kind: 'heading', text: trimmed.replace(/^#{1,3}\s+/, '') });
      continue;
    }

    const stripped = trimmed.replace(/^[-*•]\s+/, '').replace(/^\*\*|\*\*$/g, '');

    if (JAPANESE_CHAR_RE.test(stripped)) {
      out.push({
        kind: 'jp',
        text: stripped.replace(/^(?:Japanese|JP)\s*[:：]\s*/i, ''),
      });
      continue;
    }

    if (
      (stripped.startsWith('(') && stripped.endsWith(')')) ||
      /^(?:English|EN|Meaning)\s*[:：]/i.test(stripped)
    ) {
      out.push({
        kind: 'english',
        text: stripped.replace(/^(?:English|EN|Meaning)\s*[:：]\s*/i, ''),
      });
      continue;
    }

    out.push({
      kind: 'romaji',
      text: stripped.replace(/^Romaji\s*[:：]\s*/i, ''),
    });
  }

  return out;
}

function loadSavedScriptForUser(userId: string | null): string {
  const saved = readUserJson<unknown>(
    userId,
    'presentation_script',
    OFFLINE_STARTER_SCRIPT
  );
  if (typeof saved === 'string' && saved.trim()) return saved;
  return OFFLINE_STARTER_SCRIPT;
}

export function PresentationCoachModal() {
  const prefersReducedMotion = useReducedMotion();
  const {
    user,
    presentationCoachOpen,
    closePresentationCoach,
    activeDayId,
    simulatedOsakaDay,
    profile,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    pollVotes,
    liveWeather,
  } = useTripStore();

  const userId = user?.id ?? null;
  const speech = useJapaneseSpeech();

  const [activeTab, setActiveTab] = useState<CoachTab>('script');
  const [targetMinutes, setTargetMinutes] = useState<TargetLengthMin>(2);
  const [selectedHighlights, setSelectedHighlights] = useState<string[]>([
    'Uji Matcha & Byodoin',
    'Wadaiko Drumming',
    'Takoyaki Party',
  ]);
  const [scriptText, setScriptText] = useState<string>(() =>
    loadSavedScriptForUser(userId)
  );
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  // Teleprompter + Rehearsal Timer
  const [showRomaji, setShowRomaji] = useState(true);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Voice Pronunciation Recorder + Grading
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const draftAbortRef = useRef<AbortController | null>(null);
  const gradeAbortRef = useRef<AbortController | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(() =>
    Array.from({ length: 20 }, () => 0.12)
  );
  const [micError, setMicError] = useState<string | null>(null);

  const [isGrading, setIsGrading] = useState(false);
  const [gradeFeedback, setGradeFeedback] = useState<string>('');
  const [gradeActions, setGradeActions] = useState<AssistantAction[]>([]);
  const [gradeError, setGradeError] = useState<string | null>(null);

  // Re-hydrate isolated user script and clear transient feedback on account change or vault sync
  useEffect(() => {
    draftAbortRef.current?.abort();
    gradeAbortRef.current?.abort();
    recorderRef.current?.cancel();
    setIsDrafting(false);
    setIsGrading(false);
    setIsRecording(false);
    setTimerRunning(false);
    setTimerSeconds(0);
    setGradeFeedback('');
    setGradeActions([]);
    setDraftError(null);
    setGradeError(null);
    setMicError(null);
    setScriptText(loadSavedScriptForUser(userId));

    return subscribeVaultHydrated((hydratedUid) => {
      if (hydratedUid !== null && hydratedUid !== userId) return;
      setScriptText(loadSavedScriptForUser(userId));
    });
  }, [userId]);

  const updateAndPersistScript = (nextScript: string) => {
    setScriptText(nextScript);
    writeUserJson(userId, 'presentation_script', nextScript);
  };

  // Rehearsal timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Clean up on modal close or unmount
  useEffect(() => {
    if (!presentationCoachOpen) {
      recorderRef.current?.cancel();
      draftAbortRef.current?.abort();
      gradeAbortRef.current?.abort();
      speech.stop();
      setIsRecording(false);
      setTimerRunning(false);
      setIsDrafting(false);
      setIsGrading(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePresentationCoach();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closePresentationCoach, presentationCoachOpen, speech]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      draftAbortRef.current?.abort();
      gradeAbortRef.current?.abort();
    };
  }, []);

  const parsedLines = useMemo(() => parseScriptLines(scriptText), [scriptText]);
  const japaneseSpeechText = useMemo(
    () =>
      parsedLines
        .filter((l) => l.kind === 'jp')
        .map((l) => l.text)
        .join(' '),
    [parsedLines]
  );

  const shadowPhrases = useMemo(
    () =>
      gradeActions.filter(
        (
          a
        ): a is Extract<AssistantAction, { type: 'speak_japanese' }> =>
          a.type === 'speak_japanese'
      ),
    [gradeActions]
  );

  const buildCurrentContext = () =>
    buildTripAiContext({
      userId,
      activeTab: 'itinerary',
      activeDayId,
      simulatedOsakaDay,
      profile,
      checklist,
      packingItems,
      expenses,
      fxRate,
      includeUsj,
      dayNotes,
      pollVotes,
      liveWeather,
    });

  const toggleHighlight = (topic: string) => {
    setSelectedHighlights((prev) =>
      prev.includes(topic)
        ? prev.filter((item) => item !== topic)
        : [...prev, topic]
    );
  };

  const handleDraftSpeech = async () => {
    if (isDrafting) {
      draftAbortRef.current?.abort();
      setIsDrafting(false);
      return;
    }

    const controller = new AbortController();
    draftAbortRef.current = controller;
    setIsDrafting(true);
    setDraftError(null);

    const topicsText =
      selectedHighlights.length > 0
        ? selectedHighlights.join(', ')
        : 'Uji Matcha, Wadaiko Drumming, and Osaka food';

    const studentName =
      profile.displayName && profile.displayName !== 'CIT-U Delegate'
        ? profile.displayName
        : 'a CIT-U student from Cebu';

    const prompt = `Draft a beginner-friendly, natural polite Japanese (desu/masu) Final Presentation speech for Thu, Jan 28 (9:20–10:50) at Setsunan University in front of Prof. Kamada, Prof. Fujimoto, and 27 international students.
Speaker: ${studentName} (CIT-U, Cebu, Philippines).
Target speaking length: about ${targetMinutes} ${targetMinutes === 1 ? 'minute' : 'minutes'}.
Highlights to weave in: ${topicsText}.
Format each short section cleanly as 3 lines with a blank line between stanzas:
Line 1: Japanese (natural kanji + kana)
Line 2: Romaji
Line 3: (English meaning in parentheses)
Output ONLY the presentation script stanzas so I can read it directly on my teleprompter.`;

    let streamed = '';
    const res = await streamTripAssistant({
      messages: [{ role: 'user', text: prompt }],
      tripContext: buildCurrentContext(),
      activeTab: 'itinerary',
      mode: 'detailed',
      signal: controller.signal,
      onDelta: (delta) => {
        streamed += delta;
        setScriptText(streamed);
      },
    });

    setIsDrafting(false);
    if (controller.signal.aborted) {
      if (streamed.trim()) {
        writeUserJson(userId, 'presentation_script', streamed);
      }
      return;
    }
    if (!res.ok) {
      setDraftError(res.error ?? 'Could not draft speech right now.');
    } else if (res.reply) {
      updateAndPersistScript(res.reply);
    } else if (streamed.trim()) {
      writeUserJson(userId, 'presentation_script', streamed);
    }
  };

  const submitVoiceForGrading = async (recorded: RecordedWavResult) => {
    const controller = new AbortController();
    gradeAbortRef.current = controller;
    setIsGrading(true);
    setGradeError(null);
    setGradeFeedback('');
    setGradeActions([]);

    const prompt = `Here is my spoken Japanese rehearsal (${recorded.durationSec}s audio) for the Thu, Jan 28 Setsunan Final Presentation (target: ${targetMinutes} min).

My planned script:
${scriptText.slice(0, 1800)}

Please evaluate my pronunciation, long vowels, polite desu/masu phrasing, and pacing, and give 1–2 speak_japanese shadow phrases for the trickiest lines.`;

    let streamed = '';
    const res = await streamTripAssistant({
      messages: [{ role: 'user', text: prompt }],
      tripContext: buildCurrentContext(),
      audio: { base64: recorded.base64, mimeType: recorded.mimeType },
      voiceIntent: 'coach_presentation',
      activeTab: 'itinerary',
      mode: 'detailed',
      signal: controller.signal,
      onDelta: (delta) => {
        streamed += delta;
        setGradeFeedback(streamed);
      },
    });

    setIsGrading(false);
    if (!res.ok) {
      setGradeError(res.error ?? 'Could not grade your pronunciation right now.');
    } else {
      if (res.reply) setGradeFeedback(res.reply);
      if (res.actions) setGradeActions(res.actions);
    }
  };

  const handleStartRecording = async () => {
    setMicError(null);
    setGradeError(null);
    speech.stop();

    if (!recorderRef.current) {
      recorderRef.current = new AudioRecorderController();
    }

    try {
      setRecordSeconds(0);
      setTimerSeconds(0);
      setTimerRunning(true);
      await recorderRef.current.start({
        onLevels: (bars) => setWaveBars(bars),
        onDuration: (sec) => {
          setRecordSeconds(sec);
          setTimerSeconds(sec);
        },
        onAutoStop: (result) => {
          setIsRecording(false);
          setTimerRunning(false);
          void submitVoiceForGrading(result);
        },
      });
      setIsRecording(true);
    } catch (err) {
      setIsRecording(false);
      setTimerRunning(false);
      setMicError(
        err instanceof Error
          ? err.message
          : 'Could not start the microphone right now. Check browser permissions and try again.'
      );
    }
  };

  const handleStopAndGrade = () => {
    const result = recorderRef.current?.stop();
    setIsRecording(false);
    setTimerRunning(false);
    if (!result) {
      setMicError('Recording was too short to grade. Try speaking for at least 2 seconds.');
      return;
    }
    void submitVoiceForGrading(result);
  };

  const handleCancelRecording = () => {
    recorderRef.current?.cancel();
    setIsRecording(false);
    setTimerRunning(false);
    setWaveBars(Array.from({ length: 20 }, () => 0.12));
  };

  const targetSeconds = targetMinutes * 60;
  const timerPercent = Math.min(100, Math.round((timerSeconds / targetSeconds) * 100));
  const isOverTarget = timerSeconds > targetSeconds;

  return (
    <AnimatePresence>
      {presentationCoachOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="presentation-coach-heading"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={closePresentationCoach}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.98, y: 6 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-3xl max-h-[92dvh] overflow-y-auto surface-modal p-5 sm:p-7 space-y-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[var(--text-muted)]">
                  Thu, Jan 28 · 9:20–10:50 · Prof. Kamada & Fujimoto
                </p>
                <h2
                  id="presentation-coach-heading"
                  className="text-lg sm:text-xl font-semibold text-[var(--text-primary)]"
                >
                  Jan 28 Japanese Speech Coach
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Private · Saved only to your account.
                </p>
              </div>
              <button
                type="button"
                onClick={closePresentationCoach}
                aria-label="Close Japanese Speech Coach"
                className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            {/* 2 Monochrome Tabs */}
            <div
              role="tablist"
              aria-label="Speech Coach sections"
              className="grid grid-cols-2 p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-default)] gap-1"
            >
              {(
                [
                  { id: 'script' as const, label: 'Build Script' },
                  { id: 'rehearse' as const, label: 'Rehearse & Grade Voice' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] px-3 rounded-[8px] text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Build Script */}
            {activeTab === 'script' ? (
              <div className="space-y-5">
                {/* Target Length */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Target speech length
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {([1, 2, 3] as const).map((min) => {
                      const active = targetMinutes === min;
                      return (
                        <button
                          key={min}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setTargetMinutes(min)}
                          className={`min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {min} min
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Highlights Picker */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Pick trip moments to mention
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {HIGHLIGHT_TOPICS.map((topic) => {
                      const picked = selectedHighlights.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleHighlight(topic)}
                          className={`min-h-[44px] px-3 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer ${
                            picked
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--text-primary)] font-semibold'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Draft CTA */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleDraftSpeech()}
                    className="btn-primary"
                  >
                    {isDrafting ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop Drafting</span>
                      </>
                    ) : (
                      <span>Draft Japanese Speech (AI)</span>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateAndPersistScript(OFFLINE_STARTER_SCRIPT);
                        setDraftError(null);
                      }}
                      className="btn-ghost"
                    >
                      Reset starter
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('rehearse')}
                      className="btn-secondary"
                    >
                      Rehearse Speech →
                    </button>
                  </div>
                </div>

                {draftError && (
                  <p role="alert" className="text-xs font-medium text-[var(--accent-urgent)]">
                    {draftError}
                  </p>
                )}

                {/* Editable Script Textarea */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="presentation-script-editor"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Your presentation script
                    </label>
                    <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums">
                      {scriptText.trim().length} chars
                    </span>
                  </div>
                  <textarea
                    id="presentation-script-editor"
                    rows={9}
                    value={scriptText}
                    onChange={(e) => updateAndPersistScript(e.target.value)}
                    placeholder="Write or draft your Japanese speech here..."
                    className="input-field font-jp py-3 leading-relaxed resize-y"
                  />
                </div>
              </div>
            ) : (
              /* Tab 2: Rehearse & Grade Voice */
              <div className="space-y-5">
                {/* Cue-Card Teleprompter Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={showRomaji}
                      onClick={() => setShowRomaji((prev) => !prev)}
                      className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium border transition-colors cursor-pointer ${
                        showRomaji
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      Show Romaji: {showRomaji ? 'ON' : 'OFF'}
                    </button>

                    <button
                      type="button"
                      disabled={!japaneseSpeechText}
                      onClick={() => speech.speak('coach-slow', japaneseSpeechText, 0.7)}
                      className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                        speech.speakingId === 'coach-slow'
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>{speech.speakingId === 'coach-slow' ? 'Stop' : 'Listen 0.7×'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!japaneseSpeechText}
                      onClick={() => speech.speak('coach-normal', japaneseSpeechText, 1.0)}
                      className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                        speech.speakingId === 'coach-normal'
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>{speech.speakingId === 'coach-normal' ? 'Stop' : 'Listen 1.0×'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('script')}
                    className="btn-ghost"
                  >
                    Edit Script
                  </button>
                </div>

                {speech.statusMessage && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {speech.statusMessage}
                  </p>
                )}

                {/* Cue-Card Teleprompter Surface */}
                <div
                  aria-label="Speech cue-card teleprompter"
                  className="surface-subtle p-5 sm:p-6 max-h-[260px] overflow-y-auto space-y-2.5"
                >
                  {parsedLines.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">
                      Your script is empty. Switch to Build Script to draft or paste your speech.
                    </p>
                  ) : (
                    parsedLines.map((line, idx) => {
                      if (line.kind === 'romaji' && !showRomaji) return null;
                      if (line.kind === 'heading') {
                        return (
                          <p
                            key={`cue-${idx}`}
                            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] pt-2 first:pt-0"
                          >
                            {line.text}
                          </p>
                        );
                      }
                      if (line.kind === 'jp') {
                        return (
                          <p
                            key={`cue-${idx}`}
                            className="font-jp text-lg sm:text-xl font-medium text-[var(--text-primary)] leading-relaxed pt-2 first:pt-0"
                          >
                            {line.text}
                          </p>
                        );
                      }
                      if (line.kind === 'romaji') {
                        return (
                          <p
                            key={`cue-${idx}`}
                            className="text-sm text-[var(--text-secondary)] leading-relaxed"
                          >
                            {line.text}
                          </p>
                        );
                      }
                      return (
                        <p
                          key={`cue-${idx}`}
                          className="text-xs text-[var(--text-muted)] pb-1"
                        >
                          {line.text}
                        </p>
                      );
                    })
                  )}
                </div>

                {/* Live Rehearsal Pacing Timer */}
                <div className="surface-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs text-[var(--text-muted)]">
                        Rehearsal pace timer
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono-data text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatRecordingDuration(timerSeconds)}
                        </span>
                        <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                          / {formatRecordingDuration(targetSeconds)} target
                        </span>
                        {isOverTarget && (
                          <span className="text-xs font-medium text-[var(--accent-urgent)]">
                            Over target
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((prev) => !prev)}
                        className="btn-secondary"
                      >
                        {timerRunning ? (
                          <>
                            <Pause className="w-4 h-4" strokeWidth={1.9} />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" strokeWidth={1.9} />
                            <span>Start Timer</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerRunning(false);
                          setTimerSeconds(0);
                        }}
                        aria-label="Reset rehearsal timer"
                        className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${timerPercent}%`,
                        backgroundColor: isOverTarget
                          ? 'var(--accent-urgent)'
                          : 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                {/* Voice Recording & Pronunciation Check */}
                <div className="space-y-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      disabled={isGrading}
                      onClick={() => void handleStartRecording()}
                      className="btn-primary w-full disabled:opacity-50"
                    >
                      <Mic className="w-4 h-4" strokeWidth={1.9} />
                      <span>
                        {isGrading
                          ? 'Reviewing your pronunciation…'
                          : 'Record & Check My Pronunciation (AI)'}
                      </span>
                    </button>
                  ) : (
                    <div className="surface-card p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          Recording your speech…
                        </span>
                        <span className="font-mono-data text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatRecordingDuration(recordSeconds)} / 0:45
                        </span>
                      </div>

                      {/* 20-bar Live Monochrome Audio Waveform */}
                      <div
                        aria-hidden="true"
                        className="h-10 flex items-center justify-between gap-1 px-2 rounded-[10px] bg-[var(--bg-subtle)]"
                      >
                        {waveBars.map((level, i) => (
                          <span
                            key={`wave-${i}`}
                            className="flex-1 rounded-full bg-[var(--text-primary)] transition-[height] duration-75"
                            style={{
                              height: `${Math.max(14, Math.round(level * 100))}%`,
                            }}
                          />
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={handleCancelRecording}
                          className="btn-ghost"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleStopAndGrade}
                          className="btn-primary"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop & Grade Pronunciation</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {micError && (
                    <p
                      role="alert"
                      className="text-xs text-[var(--accent-urgent)] surface-subtle px-3.5 py-2.5 leading-relaxed"
                    >
                      {micError}
                    </p>
                  )}

                  {gradeError && (
                    <p
                      role="alert"
                      className="text-xs text-[var(--accent-urgent)] surface-subtle px-3.5 py-2.5 leading-relaxed"
                    >
                      {gradeError}
                    </p>
                  )}

                  {/* AI Pronunciation & Grammar Verdict */}
                  {(isGrading || gradeFeedback) && (
                    <div className="surface-card p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Pronunciation & Pacing Feedback
                        </h3>
                        {isGrading && (
                          <span className="text-xs text-[var(--text-muted)]">
                            Listening…
                          </span>
                        )}
                      </div>

                      {gradeFeedback ? (
                        <MessageContent content={gradeFeedback} />
                      ) : (
                        <div className="space-y-2 animate-pulse">
                          <div className="h-3.5 w-3/4 rounded bg-[var(--bg-subtle)]" />
                          <div className="h-3.5 w-5/6 rounded bg-[var(--bg-subtle)]" />
                          <div className="h-3.5 w-1/2 rounded bg-[var(--bg-subtle)]" />
                        </div>
                      )}

                      {shadowPhrases.length > 0 && (
                        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                          <p className="text-xs font-medium text-[var(--text-muted)]">
                            Shadow tricky phrases
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {shadowPhrases.map((item, idx) => {
                              const id = `shadow-${idx}`;
                              const playing = speech.speakingId === id;
                              return (
                                <button
                                  key={`${item.japanese}-${idx}`}
                                  type="button"
                                  onClick={() => speech.speak(id, item.japanese, 0.8)}
                                  className="btn-secondary"
                                >
                                  <Volume2 className="w-4 h-4" strokeWidth={1.9} />
                                  <span className="font-jp">
                                    {playing ? 'Stop' : `Listen: ${item.japanese}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
