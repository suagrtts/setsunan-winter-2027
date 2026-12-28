import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUp,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Info,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppTab, ToolkitSubTab } from '../data/tripData';
import { useTripStore } from '../lib/store';
import { buildTripAiContext } from '../lib/tripAiContext';
import {
  compressImageForAi,
  sanitizeAssistantReply,
  streamTripAssistant,
  type AssistantErrorCode,
  type AssistantImageInput,
  type AssistantMessage,
  type AssistantMode,
} from '../lib/tripAssistantApi';
import { AssistantActionChip } from './assistant/AssistantActionChip';
import {
  MessageContent,
  unwrapPossiblyMalformedJsonReply,
} from './assistant/MessageContent';
import { useJapaneseSpeech } from './toolkit/useJapaneseSpeech';

const CHAT_SESSION_KEY = 'kansai27_assistant_chat_v1';
const SUPABASE_FUNCTIONS_URL =
  'https://supabase.com/dashboard/project/nkpuuxfgkgjnavzfuyie/functions';

const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
const JAPANESE_PHRASE_EXTRACT_RE =
  /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF][\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3000-\u303F！？・ー、。]*/g;

const THINKING_PHASES = [
  'Checking your Osaka schedule…',
  'Converting Yen & checking weather…',
  'Writing your answer…',
];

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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function makeMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function createCompactThumbnail(previewUrl?: string): Promise<string | undefined> {
  if (!previewUrl) return undefined;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('thumb-load-failed'));
      el.src = previewUrl;
    });
    const maxDim = 220;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * maxDim) / width));
        width = maxDim;
      } else {
        width = Math.max(1, Math.round((width * maxDim) / height));
        height = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return previewUrl;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.65);
  } catch {
    return previewUrl;
  }
}

function extractJapaneseForSpeech(text: string): string {
  const clean = unwrapPossiblyMalformedJsonReply(text);
  const matches = clean.match(JAPANESE_PHRASE_EXTRACT_RE);
  if (!matches || matches.length === 0) return clean;
  return matches.slice(0, 6).join('。');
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
    // Keep only compact thumbnails (<= 35KB) so sessionStorage stays well within quota
    const lean = messages.slice(-24).map((m) => ({
      ...m,
      imagePreviewUrl:
        m.imagePreviewUrl && m.imagePreviewUrl.length <= 35_000
          ? m.imagePreviewUrl
          : undefined,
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
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamingHasText, setStreamingHasText] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [wideMode, setWideMode] = useState(false);
  const [responseMode, setResponseMode] = useState<AssistantMode>('fast');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const [voiceSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const voiceBaseTextRef = useRef<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingMsgIdRef = useRef<string | null>(null);

  const openTaskCount = useMemo(
    () => checklist.filter((item) => !item.isDone).length,
    [checklist]
  );

  const starterPrompts = STARTER_PROMPTS[activeTab] ?? STARTER_PROMPTS.overview;

  const stopVoiceInput = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  }, []);

  const toggleVoiceInput = useCallback(() => {
    if (listening) {
      stopVoiceInput();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      voiceBaseTextRef.current = inputText.trim();

      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        const prefix = voiceBaseTextRef.current;
        const combined = prefix ? `${prefix} ${transcript.trim()}` : transcript.trim();
        setInputText(combined);
      };

      rec.onerror = () => {
        recognitionRef.current = null;
        setListening(false);
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setListening(false);
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  }, [inputText, listening, stopVoiceInput]);

  // Clean up voice input when closing drawer or unmounting
  useEffect(() => {
    if (!assistantOpen && listening) {
      stopVoiceInput();
    }
  }, [assistantOpen, listening, stopVoiceInput]);

  const stopGenerating = useCallback(() => {
    const controller = abortControllerRef.current;
    if (controller) {
      controller.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceInput();
      stopGenerating();
    };
  }, [stopGenerating, stopVoiceInput]);

  // Persist conversation cleanly in sessionStorage (skip mid-stream thrash until settled or message count changes)
  useEffect(() => {
    if (sending) return;
    writeStoredMessages(messages);
  }, [messages, sending]);

  // Rotate calm thinking indicator while waiting for first streamed chunk
  useEffect(() => {
    if (!sending || streamingHasText) {
      setThinkingStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setThinkingStep((prev) => (prev + 1) % THINKING_PHASES.length);
    }, 1700);
    return () => window.clearInterval(timer);
  }, [sending, streamingHasText]);

  // Escape to close drawer + stop audio/voice
  useEffect(() => {
    if (!assistantOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        speech.stop();
        stopVoiceInput();
        closeAssistant();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assistantOpen, closeAssistant, speech, stopVoiceInput]);

  // Focus input when opened
  useEffect(() => {
    if (!assistantOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [assistantOpen]);

  // Gently keep latest streamed line in view
  const latestMessageLen = messages.length > 0 ? messages[messages.length - 1].text.length : 0;
  useEffect(() => {
    if (!assistantOpen) return;
    scrollEndRef.current?.scrollIntoView({
      behavior: prefersReduced || streamingHasText ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [assistantOpen, latestMessageLen, messages.length, notice, prefersReduced, sending, streamingHasText]);

  const sendMessage = useCallback(
    async (overrideText?: string) => {
      if (sending) return;
      stopVoiceInput();

      const textToSend = (overrideText ?? inputText).trim();
      const imageToSend = attachedImage;

      if (!textToSend && !imageToSend) return;

      const userPrompt =
        textToSend || 'Translate this photo clearly with prices in Yen and Pesos.';

      const compactThumb = imageToSend?.previewUrl
        ? await createCompactThumbnail(imageToSend.previewUrl)
        : undefined;

      const userMsg: AssistantMessage = {
        id: makeMessageId(),
        role: 'user',
        text: userPrompt,
        createdAt: new Date().toISOString(),
        imagePreviewUrl: compactThumb ?? imageToSend?.previewUrl,
      };

      const draftAssistantId = makeMessageId();
      const nextHistory = [...messages, userMsg];

      const controller = new AbortController();
      abortControllerRef.current = controller;
      streamingMsgIdRef.current = draftAssistantId;

      setMessages(nextHistory);
      setInputText('');
      setAttachedImage(null);
      setImageError(null);
      setNotice(null);
      setSending(true);
      setStreamingMsgId(draftAssistantId);
      setStreamingHasText(false);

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

      let accumulated = '';

      const res = await streamTripAssistant({
        messages: nextHistory.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        tripContext,
        image: imageToSend
          ? { base64: imageToSend.base64, mimeType: imageToSend.mimeType }
          : undefined,
        activeTab,
        mode: responseMode,
        signal: controller.signal,
        onDelta: (chunk) => {
          if (!chunk || streamingMsgIdRef.current !== draftAssistantId) return;
          accumulated += chunk;
          const liveText = accumulated;
          setStreamingHasText(true);
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === draftAssistantId);
            if (!exists) {
              return [
                ...prev,
                {
                  id: draftAssistantId,
                  role: 'assistant',
                  text: liveText,
                  createdAt: new Date().toISOString(),
                },
              ];
            }
            return prev.map((m) =>
              m.id === draftAssistantId ? { ...m, text: liveText } : m
            );
          });
        },
      });

      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }

      // If New chat wiped this stream while in flight, ignore late completion
      if (streamingMsgIdRef.current !== draftAssistantId) {
        setSending(false);
        setStreamingMsgId(null);
        setStreamingHasText(false);
        return;
      }

      streamingMsgIdRef.current = null;
      setSending(false);
      setStreamingMsgId(null);
      setStreamingHasText(false);

      if (!res.ok) {
        // Remove empty draft bubble if nothing streamed before error
        setMessages((prev) =>
          prev.filter((m) => m.id !== draftAssistantId || m.text.trim().length > 0)
        );
        setNotice({
          code: res.code ?? 'ERROR',
          message:
            res.error ||
            'Could not reach the Trip Assistant right now. Try again in a moment.',
        });
        return;
      }

      const finalText = unwrapPossiblyMalformedJsonReply(
        sanitizeAssistantReply(res.reply ?? accumulated)
      );

      if (res.aborted) {
        if (finalText) {
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === draftAssistantId);
            if (!exists) {
              return [
                ...prev,
                {
                  id: draftAssistantId,
                  role: 'assistant',
                  text: finalText,
                  createdAt: new Date().toISOString(),
                },
              ];
            }
            return prev.map((m) =>
              m.id === draftAssistantId ? { ...m, text: finalText } : m
            );
          });
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== draftAssistantId));
        }
        return;
      }

      const settledText =
        finalText || 'Done — let me know if you need anything else for Osaka.';

      const finalActions =
        res.actions && res.actions.length > 0 ? res.actions : undefined;
      const finalFollowUps =
        res.followUps && res.followUps.length > 0 ? res.followUps : undefined;

      setMessages((prev) => {
        const exists = prev.some((m) => m.id === draftAssistantId);
        if (!exists) {
          return [
            ...prev,
            {
              id: draftAssistantId,
              role: 'assistant',
              text: settledText,
              createdAt: new Date().toISOString(),
              actions: finalActions,
              followUps: finalFollowUps,
              model: res.model,
            },
          ];
        }
        return prev.map((m) =>
          m.id === draftAssistantId
            ? {
                ...m,
                text: settledText,
                actions: finalActions,
                followUps: finalFollowUps,
                model: res.model,
              }
            : m
        );
      });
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
      responseMode,
      sending,
      stopVoiceInput,
    ]
  );

  // Consume prefill prompt from Cmd+K or contextual Ask AI buttons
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

  const handleCopyReply = async (msgId: string, rawText: string) => {
    const cleanText = unwrapPossiblyMalformedJsonReply(rawText);
    try {
      await navigator.clipboard.writeText(cleanText);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = cleanText;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // ignore clipboard denial
      }
    }
    setCopiedMsgId(msgId);
    window.setTimeout(() => {
      setCopiedMsgId((curr) => (curr === msgId ? null : curr));
    }, 1600);
  };

  const handleNewChat = () => {
    speech.stop();
    stopVoiceInput();
    streamingMsgIdRef.current = null;
    stopGenerating();
    setSending(false);
    setStreamingMsgId(null);
    setStreamingHasText(false);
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

  const handleClose = () => {
    speech.stop();
    stopVoiceInput();
    closeAssistant();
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
          onClick={handleClose}
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
        >
          <motion.aside
            initial={prefersReduced ? false : { x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { x: 28, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              wideMode ? 'max-w-3xl' : 'max-w-lg'
            } h-[100dvh] bg-[var(--bg-elevated)] border-l border-[var(--border-default)] flex flex-col overflow-hidden transition-[max-width] duration-200 ease-out`}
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

                  {/* Desktop Expandable Wide Mode Toggle */}
                  <button
                    type="button"
                    onClick={() => setWideMode((w) => !w)}
                    aria-pressed={wideMode}
                    aria-label={wideMode ? 'Switch to side panel' : 'Expand to wide view'}
                    title={wideMode ? 'Side panel' : 'Wide view'}
                    className="hidden md:inline-flex min-h-[44px] min-w-[44px] rounded-[8px] items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    {wideMode ? (
                      <Minimize2 className="w-4 h-4" strokeWidth={1.9} />
                    ) : (
                      <Maximize2 className="w-4 h-4" strokeWidth={1.9} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClose}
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
                <div className="space-y-5">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isStreamingThis =
                      !isUser && sending && streamingMsgId === msg.id;
                    const cleanText = isUser
                      ? msg.text
                      : unwrapPossiblyMalformedJsonReply(msg.text);
                    const hasJapanese = !isUser && JAPANESE_CHAR_RE.test(cleanText);
                    const speechKey = `reply-jp-${msg.id}`;
                    const isSpeakingReply = speech.speakingId === speechKey;
                    const isCopied = copiedMsgId === msg.id;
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
                              className="w-40 max-h-40 object-cover rounded-[8px] mb-2 border border-black/15"
                            />
                          )}

                          {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          ) : (
                            <div>
                              <MessageContent content={cleanText} />
                              {isStreamingThis && !prefersReduced && (
                                <span
                                  aria-hidden="true"
                                  className="inline-block w-[2px] h-4 mt-1 align-middle bg-[var(--text-primary)] animate-pulse"
                                />
                              )}
                            </div>
                          )}
                        </div>

                        {/* Per-Message Utility Strip (shown once message finishes streaming) */}
                        {!isUser && !isStreamingThis && (
                          <div className="flex flex-wrap items-center gap-1 -mt-1">
                            <button
                              type="button"
                              onClick={() => void handleCopyReply(msg.id, cleanText)}
                              className="btn-ghost !text-xs !px-2.5"
                              aria-label="Copy assistant reply"
                            >
                              {isCopied ? (
                                <>
                                  <Check
                                    className="w-3.5 h-3.5"
                                    strokeWidth={2.3}
                                    style={{ color: 'var(--accent-done)' }}
                                  />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            {hasJapanese && (
                              <button
                                type="button"
                                onClick={() =>
                                  speech.speak(
                                    speechKey,
                                    extractJapaneseForSpeech(cleanText),
                                    0.92
                                  )
                                }
                                className="btn-ghost !text-xs !px-2.5"
                                aria-label="Speak Japanese phrases from reply"
                              >
                                {isSpeakingReply ? (
                                  <>
                                    <VolumeX className="w-3.5 h-3.5" strokeWidth={1.9} />
                                    <span>Stop Japanese</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                                    <span>Speak Japanese</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}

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

              {/* Calm Rotating Thinking Indicator (visible until first streamed token arrives) */}
              {sending && !streamingHasText && (
                <div
                  aria-live="polite"
                  aria-label="Trip Assistant is replying"
                  className="surface-subtle p-4 space-y-3 max-w-[90%]"
                >
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    {THINKING_PHASES[thinkingStep]}
                  </p>
                  <div className="space-y-2">
                    <div className="h-2.5 w-3/4 rounded bg-[var(--bg-active)] animate-pulse" />
                    <div className="h-2.5 w-full rounded bg-[var(--bg-active)] animate-pulse" />
                    <div className="h-2.5 w-1/2 rounded bg-[var(--bg-active)] animate-pulse" />
                  </div>
                </div>
              )}

              {/* Graceful Setup / Offline / Error Notice */}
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
                        <ExternalLink
                          className="w-3.5 h-3.5 text-[var(--text-muted)]"
                          strokeWidth={1.9}
                        />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Footer Input Composer */}
            <footer className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 space-y-2.5">
              {/* Composer Toolbar: Fast / Detailed Toggle + Live Voice Status */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5"
                  role="group"
                  aria-label="Response depth"
                >
                  {(
                    [
                      { key: 'fast', label: 'Fast' },
                      { key: 'detailed', label: 'Detailed' },
                    ] as const
                  ).map((opt) => {
                    const active = responseMode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setResponseMode(opt.key)}
                        aria-pressed={active}
                        className="min-h-[44px] px-3 rounded-[8px] text-xs font-medium transition-colors cursor-pointer"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-primary)',
                              }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {listening ? (
                  <button
                    type="button"
                    onClick={stopVoiceInput}
                    className="min-h-[44px] px-3 rounded-[8px] bg-[var(--bg-active)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full bg-[var(--text-primary)] animate-pulse"
                      aria-hidden="true"
                    />
                    <span>Listening… tap to stop</span>
                  </button>
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">
                    {responseMode === 'fast'
                      ? 'Quick 1–2s answers'
                      : 'Longer step-by-step plans'}
                  </span>
                )}
              </div>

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

                {voiceSupported && (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={sending}
                    aria-pressed={listening}
                    aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                    title={listening ? 'Stop voice input' : 'Speak your question'}
                    className="min-h-[44px] min-w-[44px] rounded-[10px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    style={
                      listening
                        ? {
                            backgroundColor: 'var(--ink-solid-bg)',
                            borderColor: 'var(--ink-solid-bg)',
                            color: 'var(--ink-solid-fg)',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {listening ? (
                      <MicOff className="w-4 h-4" strokeWidth={1.9} />
                    ) : (
                      <Mic className="w-4 h-4" strokeWidth={1.9} />
                    )}
                  </button>
                )}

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
                        : listening
                          ? 'Speak now…'
                          : 'Ask about trains, Yen prices, schedule, or photos…'
                    }
                    className="input-field resize-none py-2.5 max-h-28 leading-snug"
                  />
                </div>

                {sending ? (
                  <button
                    type="button"
                    onClick={stopGenerating}
                    aria-label="Stop generating"
                    title="Stop generating"
                    className="btn-primary !min-w-[44px] !px-3 shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim() && !attachedImage}
                    aria-label="Send message"
                    className="btn-primary !min-w-[44px] !px-3 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
                  </button>
                )}
              </form>
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
