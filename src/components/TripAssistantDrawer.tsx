import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUp,
  Camera,
  ExternalLink,
  Info,
  MessageSquare,
  RotateCcw,
  X,
} from 'lucide-react';
import type { AppTab, ToolkitSubTab } from '../data/tripData';
import { useTripStore } from '../lib/store';
import { buildTripAiContext } from '../lib/tripAiContext';
import {
  askTripAssistant,
  compressImageForAi,
  type AssistantErrorCode,
  type AssistantImageInput,
  type AssistantMessage,
} from '../lib/tripAssistantApi';
import { AssistantActionChip } from './assistant/AssistantActionChip';
import { MessageContent } from './assistant/MessageContent';
import { useJapaneseSpeech } from './toolkit/useJapaneseSpeech';

const CHAT_SESSION_KEY = 'kansai27_assistant_chat_v1';
const SUPABASE_FUNCTIONS_URL =
  'https://supabase.com/dashboard/project/nkpuuxfgkgjnavzfuyie/functions';

const STARTER_PROMPTS: Record<AppTab, string[]> = {
  overview: [
    'What should I finish first this week?',
    'Walk me through my Jan 17 arrival from KIX',
    'How much pocket money should I bring?',
  ],
  itinerary: [
    'Plan an afternoon around Uji & Kyoto',
    "What's the schedule for Awaji Island?",
    'Help me prepare for my Jan 28 presentation',
  ],
  transit: [
    'How do I get from Noe Dorm to Dotonbori?',
    'Which bus goes to Setsunan University?',
    'What if I accidentally board a Keihan Express?',
  ],
  budget: [
    'Review my spending vs. my trip budget',
    'Log ¥1,200 lunch at Setsunan cafeteria on cash',
    'How does Japan 10% Tax-Free work?',
  ],
  packing: [
    'What clothes do I need for 2°C in Osaka?',
    'What should go in my Awaji Island daypack?',
    'Check if my luggage weight is safe',
  ],
  toolkit: [
    'How do I ask for no pork at a ramen shop?',
    'Translate a Japanese menu photo',
    'Teach me 3 useful Osaka slang phrases',
  ],
};

const PHOTO_QUICK_PROMPTS = [
  'Translate menu & prices (₱)',
  'Explain signs / buttons',
  'Check ingredients / pork',
];

function makeMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readStoredMessages(): AssistantMessage[] {
  try {
    const raw = window.sessionStorage.getItem(CHAT_SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AssistantMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as AssistantMessage).role === 'user' ||
            (m as AssistantMessage).role === 'assistant') &&
          typeof (m as AssistantMessage).text === 'string'
      )
      .slice(-24);
  } catch {
    return [];
  }
}

function writeStoredMessages(messages: AssistantMessage[]): void {
  try {
    // Strip large inline base64 previews so sessionStorage never exceeds quota
    const lean = messages.slice(-24).map((m) => ({
      ...m,
      imagePreviewUrl: undefined,
    }));
    window.sessionStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(lean));
  } catch {
    // ignore storage errors
  }
}

interface NoticeState {
  code: AssistantErrorCode;
  message: string;
}

export function TripAssistantDrawer({
  activeTab,
  onNavigateTab,
}: {
  activeTab: AppTab;
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}) {
  const {
    assistantOpen,
    assistantPrefill,
    closeAssistant,
    clearAssistantPrefill,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    pollVotes,
    profile,
    liveWeather,
    activeDayId,
    isOffline,
  } = useTripStore();

  const prefersReduced = useReducedMotion();
  const speech = useJapaneseSpeech();

  const [messages, setMessages] = useState<AssistantMessage[]>(readStoredMessages);
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<AssistantImageInput | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const openTaskCount = useMemo(
    () => checklist.filter((item) => !item.isDone).length,
    [checklist]
  );

  const starterPrompts = STARTER_PROMPTS[activeTab] ?? STARTER_PROMPTS.overview;

  // Persist conversation cleanly in sessionStorage
  useEffect(() => {
    writeStoredMessages(messages);
  }, [messages]);

  // Escape to close drawer + stop any ongoing speech
  useEffect(() => {
    if (!assistantOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        speech.stop();
        closeAssistant();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assistantOpen, closeAssistant, speech]);

  // Focus input when opened
  useEffect(() => {
    if (!assistantOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [assistantOpen]);

  // Scroll to bottom when new messages or loading state arrive
  useEffect(() => {
    if (!assistantOpen) return;
    scrollEndRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [assistantOpen, messages.length, notice, prefersReduced, sending]);

  const sendMessage = useCallback(
    async (overrideText?: string) => {
      if (sending) return;
      const textToSend = (overrideText ?? inputText).trim();
      const imageToSend = attachedImage;

      if (!textToSend && !imageToSend) return;

      const userPrompt =
        textToSend || 'Translate this photo clearly with prices in Yen and Pesos.';

      const userMsg: AssistantMessage = {
        id: makeMessageId(),
        role: 'user',
        text: userPrompt,
        createdAt: new Date().toISOString(),
        imagePreviewUrl: imageToSend?.previewUrl,
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInputText('');
      setAttachedImage(null);
      setImageError(null);
      setNotice(null);
      setSending(true);

      const tripContext = buildTripAiContext({
        activeTab,
        activeDayId,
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

      const res = await askTripAssistant({
        messages: nextHistory.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        tripContext,
        image: imageToSend
          ? { base64: imageToSend.base64, mimeType: imageToSend.mimeType }
          : undefined,
        activeTab,
      });

      setSending(false);

      if (!res.ok) {
        setNotice({
          code: res.code ?? 'ERROR',
          message:
            res.error ||
            'Could not reach the Trip Assistant right now. Try again in a moment.',
        });
        return;
      }

      const assistantMsg: AssistantMessage = {
        id: makeMessageId(),
        role: 'assistant',
        text: res.reply || 'Done — let me know if you need anything else for Osaka.',
        createdAt: new Date().toISOString(),
        actions: res.actions && res.actions.length > 0 ? res.actions : undefined,
        followUps: res.followUps && res.followUps.length > 0 ? res.followUps : undefined,
        model: res.model,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    },
    [
      activeDayId,
      activeTab,
      attachedImage,
      checklist,
      dayNotes,
      expenses,
      fxRate,
      includeUsj,
      inputText,
      liveWeather,
      messages,
      packingItems,
      pollVotes,
      profile,
      sending,
    ]
  );

  // Consume prefill prompt from Cmd+K or other triggers
  useEffect(() => {
    if (!assistantOpen || !assistantPrefill) return;
    const prefill = assistantPrefill.trim();
    clearAssistantPrefill();
    if (!prefill) return;
    void sendMessage(prefill);
  }, [assistantOpen, assistantPrefill, clearAssistantPrefill, sendMessage]);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    try {
      const compressed = await compressImageForAi(file);
      setAttachedImage(compressed);
      inputRef.current?.focus();
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : 'Could not prepare that photo. Try a JPG or PNG.'
      );
    }
  };

  const handleNewChat = () => {
    speech.stop();
    setMessages([]);
    setNotice(null);
    setAttachedImage(null);
    setImageError(null);
    try {
      window.sessionStorage.removeItem(CHAT_SESSION_KEY);
    } catch {
      // ignore
    }
    inputRef.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  const isSetupNotice =
    notice?.code === 'MISSING_GEMINI_KEY' || notice?.code === 'FUNCTION_UNAVAILABLE';

  return (
    <AnimatePresence>
      {assistantOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Trip Assistant"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            speech.stop();
            closeAssistant();
          }}
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
        >
          <motion.aside
            initial={prefersReduced ? false : { x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { x: 28, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-[100dvh] bg-[var(--bg-elevated)] border-l border-[var(--border-default)] flex flex-col overflow-hidden"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            {/* Header */}
            <header className="px-5 py-4 border-b border-[var(--border-subtle)] shrink-0 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
                    Trip Assistant
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Powered by Gemini · Knows your full Osaka schedule
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleNewChat}
                      className="btn-ghost !text-xs !px-2.5"
                      aria-label="Start new chat"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>New chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      speech.stop();
                      closeAssistant();
                    }}
                    aria-label="Close Trip Assistant"
                    className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" strokeWidth={1.9} />
                  </button>
                </div>
              </div>

              {/* Subtle Single-Line Live Context Strip */}
              <div className="chip-neutral max-w-full overflow-hidden">
                <span className="truncate tabular-nums">
                  Trip details ready ·{' '}
                  {openTaskCount === 0
                    ? 'All tasks done'
                    : `${openTaskCount} ${openTaskCount === 1 ? 'task' : 'tasks'} left`}{' '}
                  · <span className="font-mono-data">¥1 = ₱{fxRate.toFixed(2)}</span> · 13 days
                </span>
              </div>
            </header>

            {/* Messages Scroll Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
              {messages.length === 0 ? (
                <div className="space-y-5 pt-2">
                  <div className="space-y-1.5">
                    <div className="w-9 h-9 rounded-[10px] bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-primary)] mb-3">
                      <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
                    </div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      Ask anything about your Osaka trip
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      Ask about trains from Noe, daily classes, Yen prices, packing for 2°C, or attach a photo of a menu, sign, or receipt.
                    </p>
                  </div>

                  {/* Context-Aware Starter Prompts */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Suggested questions
                    </p>
                    <div className="flex flex-col gap-2">
                      {starterPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => {
                            if (prompt === 'Translate a Japanese menu photo') {
                              fileInputRef.current?.click();
                              return;
                            }
                            void sendMessage(prompt);
                          }}
                          className="min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] transition-colors text-left text-sm text-[var(--text-primary)] cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const showFollowUps =
                      !isUser &&
                      msg.id === latestAssistantId &&
                      !sending &&
                      Boolean(msg.followUps && msg.followUps.length > 0);

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col gap-2 ${
                          isUser ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={
                            isUser
                              ? 'max-w-[85%] rounded-[14px] px-4 py-3 text-sm leading-relaxed'
                              : 'w-full rounded-[14px] px-4 py-3.5 bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                          }
                          style={
                            isUser
                              ? {
                                  backgroundColor: 'var(--ink-solid-bg)',
                                  color: 'var(--ink-solid-fg)',
                                }
                              : undefined
                          }
                        >
                          {msg.imagePreviewUrl && (
                            <img
                              src={msg.imagePreviewUrl}
                              alt="Uploaded trip photo"
                              className="w-40 max-h-40 object-cover rounded-[8px] mb-2 border border-black/10"
                            />
                          )}

                          {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          ) : (
                            <MessageContent content={msg.text} />
                          )}
                        </div>

                        {/* 1-Tap Executable App Actions */}
                        {!isUser && msg.actions && msg.actions.length > 0 && (
                          <div className="flex flex-wrap gap-2 w-full">
                            {msg.actions.map((act, idx) => (
                              <AssistantActionChip
                                key={`${msg.id}-act-${idx}`}
                                actionKey={`${msg.id}-act-${idx}`}
                                action={act}
                                speech={speech}
                                onNavigateTab={onNavigateTab}
                                onCloseDrawer={closeAssistant}
                              />
                            ))}
                          </div>
                        )}

                        {/* Follow-up Suggestion Chips */}
                        {showFollowUps && msg.followUps && (
                          <div className="flex flex-wrap gap-1.5 w-full pt-0.5">
                            {msg.followUps.slice(0, 3).map((followUp) => (
                              <button
                                key={followUp}
                                type="button"
                                onClick={() => void sendMessage(followUp)}
                                className="min-h-[44px] px-3 py-1.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors text-left cursor-pointer"
                              >
                                {followUp}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Loading Skeleton State */}
              {sending && (
                <div
                  aria-live="polite"
                  aria-label="Trip Assistant is replying"
                  className="surface-subtle p-4 space-y-2.5 max-w-[88%]"
                >
                  <div className="h-3 w-2/3 rounded bg-[var(--bg-active)] animate-pulse" />
                  <div className="h-3 w-full rounded bg-[var(--bg-active)] animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-[var(--bg-active)] animate-pulse" />
                </div>
              )}

              {/* Graceful Setup / Offline / Error Notice (Calm Monochrome Card) */}
              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="surface-subtle p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Info
                      className="w-4 h-4 mt-0.5 text-[var(--text-muted)] shrink-0"
                      strokeWidth={1.9}
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {isSetupNotice
                          ? 'Gemini Assistant needs one-time setup'
                          : notice.code === 'OFFLINE'
                            ? 'You are offline'
                            : 'Could not get a reply'}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {isSetupNotice
                          ? 'Add your GEMINI_API_KEY secret and deploy the trip-assistant function in Supabase Edge Functions to enable live AI replies.'
                          : notice.message}
                      </p>
                    </div>
                  </div>

                  {isSetupNotice && (
                    <div className="pl-6">
                      <a
                        href={SUPABASE_FUNCTIONS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary !text-xs !px-3"
                      >
                        <span>Open Supabase Edge Functions</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Footer Input Composer */}
            <footer className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 space-y-2.5">
              {/* Attached Photo Thumbnail + 3 Quick Photo Prompt Chips */}
              {attachedImage && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 surface-subtle p-2">
                    {attachedImage.previewUrl && (
                      <img
                        src={attachedImage.previewUrl}
                        alt="Selected photo preview"
                        className="w-12 h-12 rounded-[6px] object-cover shrink-0 border border-[var(--border-subtle)]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        Photo ready to translate
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Pick a quick action below or type a question
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImage(null)}
                      aria-label="Remove attached photo"
                      className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {PHOTO_QUICK_PROMPTS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={sending}
                        onClick={() => void sendMessage(chip)}
                        className="min-h-[44px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-active)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {imageError && (
                <p
                  role="alert"
                  className="text-xs font-medium"
                  style={{ color: 'var(--accent-urgent)' }}
                >
                  {imageError}
                </p>
              )}

              <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImageSelect(e)}
                  className="sr-only"
                  aria-label="Attach photo to translate"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  aria-label="Attach menu or sign photo"
                  title="Attach photo (menu, sign, receipt)"
                  className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-active)] hover:border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" strokeWidth={1.9} />
                </button>

                <div className="flex-1 min-w-0">
                  <label htmlFor="trip-assistant-input" className="sr-only">
                    Ask the Trip Assistant
                  </label>
                  <textarea
                    ref={inputRef}
                    id="trip-assistant-input"
                    rows={1}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={handleTextareaKeyDown}
                    disabled={sending}
                    placeholder={
                      isOffline
                        ? 'Reconnect to ask the Trip Assistant…'
                        : 'Ask about trains, Yen prices, schedule, or photos…'
                    }
                    className="input-field resize-none py-2.5 max-h-28 leading-snug"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending || (!inputText.trim() && !attachedImage)}
                  aria-label="Send message"
                  className="btn-primary !min-w-[44px] !px-3 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
                </button>
              </form>
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
