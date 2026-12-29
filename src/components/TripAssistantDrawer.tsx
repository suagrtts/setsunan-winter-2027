import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUp,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Info,
  Languages,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  Receipt,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppTab, ToolkitSubTab } from '../data/tripData';
import {
  AudioRecorderController,
  formatRecordingDuration,
  type RecordedWavResult,
} from '../lib/audioRecorder';
import { useTripStore, type AssistantIntent } from '../lib/store';
import { buildTripAiContext } from '../lib/tripAiContext';
import {
  readUserSessionJson,
  removeUserSessionKey,
  writeUserSessionJson,
} from '../lib/userStorage';
import {
  compressImageForAi,
  sanitizeAssistantReply,
  streamTripAssistant,
  type AssistantErrorCode,
  type AssistantImageInput,
  type AssistantMessage,
  type AssistantMode,
  type AssistantVisionLens,
  type AssistantVoiceIntent,
} from '../lib/tripAssistantApi';
import { AssistantActionGroup } from './assistant/AssistantActionChip';
import {
  MessageContent,
  unwrapPossiblyMalformedJsonReply,
} from './assistant/MessageContent';
import { useJapaneseSpeech } from './toolkit/useJapaneseSpeech';

const SUPABASE_FUNCTIONS_URL =
  'https://supabase.com/dashboard/project/nkpuuxfgkgjnavzfuyie/functions';

const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
const JAPANESE_PHRASE_EXTRACT_RE =
  /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF][\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3000-\u303F！？・ー、。]*/g;

const DEFAULT_WAVE_BARS: number[] = Array.from({ length: 20 }, () => 0.14);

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

interface VisionLensOption {
  lens: AssistantVisionLens;
  label: string;
  bannerTitle: string;
  bannerHint: string;
  defaultPrompt: string;
}

const VISION_LENS_OPTIONS: VisionLensOption[] = [
  {
    lens: 'default',
    label: 'Menu & Prices',
    bannerTitle: 'Menu & Receipt Photo Lens',
    bannerHint: 'Upload or snap a Japanese menu or receipt for Yen & Peso prices',
    defaultPrompt: 'Translate this photo clearly with prices in Yen and Pesos.',
  },
  {
    lens: 'appliance',
    label: 'Washer / AC',
    bannerTitle: 'Washer / AC Remote Lens',
    bannerHint: 'Snap dorm washer, dryer, AC remote, or toilet panel buttons to decode them',
    defaultPrompt:
      'Decode the Japanese buttons on this dorm washing machine, dryer, or AC/heater remote. Tell me which buttons to press and which to avoid.',
  },
  {
    lens: 'trash',
    label: 'Trash Bin',
    bannerTitle: 'Osaka Trash Sorter Lens',
    bannerHint: 'Snap packaging or recycling marks to see the right Osaka bin & prep steps',
    defaultPrompt:
      'Which Osaka dorm trash bin does this item go in, and how should I prep the cap/label?',
  },
  {
    lens: 'food_label',
    label: 'Pork / Allergen',
    bannerTitle: 'Pork & Allergen Check Lens',
    bannerHint: 'Snap Japanese ingredients to check for pork, gelatin, alcohol & allergens',
    defaultPrompt:
      'Check this Japanese food label for pork, pork extract, gelatin, alcohol, and major allergens.',
  },
  {
    lens: 'meds',
    label: 'Meds',
    bannerTitle: 'Drugstore & Medicine Lens',
    bannerHint: 'Snap a Japanese medicine box for dosage, drowsiness & banned ingredient checks',
    defaultPrompt:
      'Translate this Japanese medicine box: what it treats, adult dosage, and check for drowsiness or banned ingredients.',
  },
  {
    lens: 'train_sign',
    label: 'Train Sign',
    bannerTitle: 'Train & Bus Sign Checker',
    bannerHint: 'Snap a platform display or bus sign to verify YES to board or WAIT',
    defaultPrompt:
      'Look at this Osaka station board or bus sign. Tell me YES to board or WAIT if it skips Noe or goes the wrong way.',
  },
];

function isPhotoIntent(intent: AssistantIntent | null): boolean {
  return (
    intent === 'receipt' ||
    intent === 'appliance' ||
    intent === 'trash' ||
    intent === 'food_label' ||
    intent === 'meds' ||
    intent === 'train_sign'
  );
}

function intentToVisionLens(intent: AssistantIntent | null): AssistantVisionLens {
  if (
    intent === 'appliance' ||
    intent === 'trash' ||
    intent === 'food_label' ||
    intent === 'meds' ||
    intent === 'train_sign'
  ) {
    return intent;
  }
  return 'default';
}

function getLensOption(lens: AssistantVisionLens): VisionLensOption {
  return VISION_LENS_OPTIONS.find((o) => o.lens === lens) ?? VISION_LENS_OPTIONS[0];
}

function makeMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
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

function readStoredMessages(userId: string | null): AssistantMessage[] {
  const parsed = readUserSessionJson<unknown>(userId, 'assistant_chat', []);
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
}

function writeStoredMessages(
  userId: string | null,
  messages: AssistantMessage[]
): void {
  if (!userId) return;
  const lean = messages.slice(-24).map((m) => ({
    ...m,
    imagePreviewUrl:
      m.imagePreviewUrl && m.imagePreviewUrl.length <= 35_000
        ? m.imagePreviewUrl
        : undefined,
  }));
  writeUserSessionJson(userId, 'assistant_chat', lean);
}

interface NoticeState {
  code: AssistantErrorCode;
  message: string;
}

interface SendPayloadOptions {
  overrideText?: string;
  audio?: RecordedWavResult;
  voiceIntent?: AssistantVoiceIntent;
  visionLens?: AssistantVisionLens;
  baseHistory?: AssistantMessage[];
}

export function TripAssistantDrawer({
  activeTab,
  onNavigateTab,
}: {
  activeTab: AppTab;
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}) {
  const {
    user,
    assistantOpen,
    assistantPrefill,
    assistantIntent,
    closeAssistant,
    clearAssistantPrefill,
    clearAssistantIntent,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    journalEntries,
    pollVotes,
    profile,
    liveWeather,
    activeDayId,
    simulatedOsakaDay,
    groupSplits,
    groupCheckins,
    isOffline,
  } = useTripStore();

  const userId = user?.id ?? null;
  const prefersReduced = useReducedMotion();
  const speech = useJapaneseSpeech();

  const [messages, setMessages] = useState<AssistantMessage[]>(() =>
    readStoredMessages(userId)
  );
  const sessionOwnerRef = useRef<string | null>(userId);
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<AssistantImageInput | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamingHasText, setStreamingHasText] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [wideMode, setWideMode] = useState(false);
  const [responseMode, setResponseMode] = useState<AssistantMode>('fast');
  const [activeVisionLens, setActiveVisionLens] = useState<AssistantVisionLens>('default');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Real universal Web Audio WAV recorder state
  const [recordingIntent, setRecordingIntent] = useState<AssistantVoiceIntent | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(DEFAULT_WAVE_BARS);

  // Drag & drop overlay state
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingMsgIdRef = useRef<string | null>(null);
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const dragDepthRef = useRef(0);

  const openTaskCount = useMemo(
    () => checklist.filter((item) => !item.isDone).length,
    [checklist]
  );

  const starterPrompts = STARTER_PROMPTS[activeTab] ?? STARTER_PROMPTS.overview;

  // Auto-grow borderless textarea up to 132px without Windows scrollbars
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(132, Math.max(44, el.scrollHeight))}px`;
  }, [inputText, assistantOpen, recordingIntent]);

  const cancelRecording = useCallback(() => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecordingIntent(null);
    setRecordingSec(0);
    setWaveBars(DEFAULT_WAVE_BARS);
  }, []);

  const stopGenerating = useCallback(() => {
    const controller = abortControllerRef.current;
    if (controller) {
      controller.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // Cleanup recorder & streams when drawer closes or component unmounts
  useEffect(() => {
    if (!assistantOpen && recordingIntent) {
      cancelRecording();
    }
  }, [assistantOpen, cancelRecording, recordingIntent]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
      stopGenerating();
    };
  }, [stopGenerating]);

  // Immediately isolate & swap chat history whenever signed-in user changes or signs out
  useEffect(() => {
    if (sessionOwnerRef.current === userId) return;
    sessionOwnerRef.current = null;
    speech.stop();
    cancelRecording();
    streamingMsgIdRef.current = null;
    stopGenerating();
    setSending(false);
    setStreamingMsgId(null);
    setStreamingHasText(false);
    setInputText('');
    setAttachedImage(null);
    setComposerError(null);
    setNotice(null);
    setActiveVisionLens('default');
    setMessages(readStoredMessages(userId));
    sessionOwnerRef.current = userId;
  }, [cancelRecording, speech, stopGenerating, userId]);

  // Persist conversation strictly inside the current user's isolated session namespace
  useEffect(() => {
    if (sending || !userId || sessionOwnerRef.current !== userId) return;
    writeStoredMessages(userId, messages);
  }, [messages, sending, userId]);

  // Rotate calm thinking status while awaiting first streamed chunk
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

  // Escape to close drawer + stop audio / recording
  useEffect(() => {
    if (!assistantOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        speech.stop();
        cancelRecording();
        closeAssistant();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assistantOpen, cancelRecording, closeAssistant, speech]);

  // Focus input when opened
  useEffect(() => {
    if (!assistantOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [assistantOpen]);

  // Gentle auto-scroll to keep latest streamed line visible (NEVER scroll away from top on empty state!)
  const latestMessageLen = messages.length > 0 ? messages[messages.length - 1].text.length : 0;
  useEffect(() => {
    if (!assistantOpen) return;
    if (messages.length === 0 && !sending && !notice) {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      return;
    }
    scrollEndRef.current?.scrollIntoView({
      behavior: prefersReduced || streamingHasText ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [
    assistantOpen,
    latestMessageLen,
    messages.length,
    notice,
    prefersReduced,
    sending,
    streamingHasText,
  ]);

  // Sync activeVisionLens whenever drawer opens with a specific camera lens intent
  useEffect(() => {
    if (!assistantOpen) return;
    if (assistantIntent) {
      setActiveVisionLens(intentToVisionLens(assistantIntent));
    }
  }, [assistantIntent, assistantOpen]);

  const sendMessage = useCallback(
    async (opts: SendPayloadOptions = {}) => {
      if (sending) return;

      const textToSend = (opts.overrideText ?? inputText).trim();
      const imageToSend = opts.baseHistory ? null : attachedImage;
      const audioToSend = opts.audio ?? null;
      const voiceIntent = opts.voiceIntent;
      const lensToSend = opts.visionLens ?? activeVisionLens;

      if (!textToSend && !imageToSend && !audioToSend) return;

      let nextHistory: AssistantMessage[];
      if (opts.baseHistory) {
        nextHistory = opts.baseHistory;
      } else {
        const userPrompt = textToSend
          ? textToSend
          : audioToSend
            ? voiceIntent === 'interpret_jp'
              ? 'Listen to this Japanese audio, translate what they said clearly, and suggest 1–2 polite Japanese replies.'
              : 'Listen to my voice question and answer clearly.'
            : getLensOption(lensToSend).defaultPrompt;

        const compactThumb = imageToSend?.previewUrl
          ? await createCompactThumbnail(imageToSend.previewUrl)
          : undefined;

        const userMsg: AssistantMessage = {
          id: makeMessageId(),
          role: 'user',
          text: userPrompt,
          createdAt: new Date().toISOString(),
          imagePreviewUrl: compactThumb ?? imageToSend?.previewUrl,
          audioDurationSec: audioToSend?.durationSec,
          voiceIntent: audioToSend ? voiceIntent ?? 'ask' : undefined,
        };

        nextHistory = [...messages, userMsg];
        setInputText('');
        setAttachedImage(null);
      }

      const draftAssistantId = makeMessageId();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      streamingMsgIdRef.current = draftAssistantId;

      setMessages(nextHistory);
      setComposerError(null);
      setNotice(null);
      setSending(true);
      setStreamingMsgId(draftAssistantId);
      setStreamingHasText(false);

      const tripContext = buildTripAiContext({
        userId,
        activeTab,
        activeDayId,
        simulatedOsakaDay,
        profile,
        checklist,
        packingItems,
        expenses,
        fxRate,
        includeUsj,
        dayNotes,
        journalEntries,
        pollVotes,
        liveWeather,
        groupSplits,
        groupCheckins,
      });

      let accumulated = '';

      const res = await streamTripAssistant({
        messages: nextHistory.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        tripContext,
        image: imageToSend
          ? { base64: imageToSend.base64, mimeType: imageToSend.mimeType }
          : undefined,
        visionLens: imageToSend || lensToSend !== 'default' ? lensToSend : undefined,
        audio: audioToSend
          ? { base64: audioToSend.base64, mimeType: audioToSend.mimeType }
          : undefined,
        voiceIntent: audioToSend ? voiceIntent ?? 'ask' : undefined,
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
      activeVisionLens,
      attachedImage,
      checklist,
      dayNotes,
      expenses,
      fxRate,
      groupCheckins,
      groupSplits,
      includeUsj,
      inputText,
      journalEntries,
      liveWeather,
      messages,
      packingItems,
      pollVotes,
      profile,
      responseMode,
      sending,
      simulatedOsakaDay,
      userId,
    ]
  );

  // Start universal Web Audio 16kHz WAV recording
  const startVoiceRecording = useCallback(
    async (intent: AssistantVoiceIntent) => {
      if (sending) return;
      if (recordingIntent) {
        cancelRecording();
        return;
      }

      speech.stop();
      setComposerError(null);

      const controller = new AudioRecorderController();
      recorderRef.current = controller;

      try {
        await controller.start({
          onLevels: (bars) => setWaveBars(bars),
          onDuration: (sec) => setRecordingSec(sec),
          onAutoStop: (wav) => {
            recorderRef.current = null;
            setRecordingIntent(null);
            setRecordingSec(0);
            setWaveBars(DEFAULT_WAVE_BARS);
            void sendMessage({ audio: wav, voiceIntent: intent });
          },
          onError: (msg) => {
            setComposerError(msg);
          },
        });
        setRecordingIntent(intent);
      } catch (err) {
        recorderRef.current = null;
        setRecordingIntent(null);
        setRecordingSec(0);
        setWaveBars(DEFAULT_WAVE_BARS);
        setComposerError(
          err instanceof Error
            ? err.message
            : 'Could not start the microphone right now.'
        );
      }
    },
    [cancelRecording, recordingIntent, sendMessage, sending, speech]
  );

  const finishAndSendVoice = useCallback(() => {
    const controller = recorderRef.current;
    const intent = recordingIntent ?? 'ask';
    recorderRef.current = null;
    setRecordingIntent(null);
    setRecordingSec(0);
    setWaveBars(DEFAULT_WAVE_BARS);

    const wav = controller?.stop() ?? null;
    if (!wav || !wav.base64) {
      setComposerError('No audio was captured. Try speaking a bit closer to the mic.');
      return;
    }

    void sendMessage({ audio: wav, voiceIntent: intent });
  }, [recordingIntent, sendMessage]);

  // Consume prefill prompt cleanly (for photo lens intents, prefill input so user can snap/upload photo first!)
  useEffect(() => {
    if (!assistantOpen || !assistantPrefill) return;
    const prefill = assistantPrefill.trim();
    clearAssistantPrefill();
    if (!prefill) return;
    if (isPhotoIntent(assistantIntent)) {
      setInputText(prefill);
      return;
    }
    void sendMessage({ overrideText: prefill });
  }, [assistantIntent, assistantOpen, assistantPrefill, clearAssistantPrefill, sendMessage]);

  const attachPhotoFile = useCallback(async (file: File) => {
    setComposerError(null);
    try {
      const compressed = await compressImageForAi(file);
      setAttachedImage(compressed);
      inputRef.current?.focus();
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Could not prepare that photo. Try a JPG or PNG.'
      );
    }
  }, []);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await attachPhotoFile(file);
  };

  // Support Ctrl+V image paste anywhere inside the drawer
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void attachPhotoFile(file);
            return;
          }
        }
      }
    },
    [attachPhotoFile]
  );

  // Support dragging and dropping a photo anywhere over the drawer
  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingPhoto(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingPhoto(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingPhoto(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void attachPhotoFile(file);
    }
  };

  const handleRegenerateLatest = useCallback(() => {
    if (sending || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const baseHistory = messages.slice(0, lastUserIdx + 1);
    void sendMessage({
      overrideText: baseHistory[lastUserIdx].text,
      baseHistory,
    });
  }, [messages, sendMessage, sending]);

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
    cancelRecording();
    streamingMsgIdRef.current = null;
    stopGenerating();
    setSending(false);
    setStreamingMsgId(null);
    setStreamingHasText(false);
    setMessages([]);
    setNotice(null);
    setAttachedImage(null);
    setComposerError(null);
    setActiveVisionLens('default');
    clearAssistantIntent();
    removeUserSessionKey(userId, 'assistant_chat');
    inputRef.current?.focus();
  };

  const handleClose = () => {
    speech.stop();
    cancelRecording();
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

  const isRecording = recordingIntent !== null;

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
          className="fixed inset-0 z-[60] bg-black/55 flex justify-end"
        >
          <motion.aside
            initial={prefersReduced ? false : { x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { x: 28, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onPaste={handlePaste}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 z-[60] w-full ${
              wideMode ? 'sm:max-w-3xl' : 'sm:max-w-lg'
            } h-[100dvh] max-h-[100dvh] bg-[var(--bg-elevated)] sm:border-l border-[var(--border-default)] flex flex-col overflow-hidden transition-[max-width] duration-200 ease-out`}
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            {/* Monochrome Drag-and-Drop Photo Overlay */}
            <AnimatePresence>
              {isDraggingPhoto && (
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  className="absolute inset-0 z-30 bg-[var(--bg-elevated)]/95 p-6 flex items-center justify-center pointer-events-none"
                >
                  <div className="w-full h-full rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] flex flex-col items-center justify-center gap-3 text-center p-6">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-primary)]">
                      <Camera className="w-5 h-5" strokeWidth={1.9} />
                    </div>
                    <p className="text-base font-semibold text-[var(--text-primary)]">
                      Drop photo of menu, sign, or receipt
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      JPG, PNG, or WebP — compressed automatically before sending
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Header */}
            <header className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] shrink-0 space-y-2">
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

                  {/* Desktop Wide Mode Toggle */}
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

              {/* Subtle Live Context Strip */}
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

            {/* Intent Banner (Camera Vision Lenses, Receipt Scanner, or Live Japanese Interpreter) */}
            {(isPhotoIntent(assistantIntent) || assistantIntent === 'interpret_jp') && (
              <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1 text-xs text-[var(--text-secondary)]">
                  {assistantIntent === 'receipt' ? (
                    <Receipt className="w-4 h-4 shrink-0 text-[var(--text-primary)]" strokeWidth={1.9} />
                  ) : assistantIntent === 'interpret_jp' ? (
                    <Languages className="w-4 h-4 shrink-0 text-[var(--text-primary)]" strokeWidth={1.9} />
                  ) : (
                    <Camera className="w-4 h-4 shrink-0 text-[var(--text-primary)]" strokeWidth={1.9} />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {assistantIntent === 'receipt'
                        ? 'Receipt Scanner'
                        : assistantIntent === 'interpret_jp'
                          ? 'Live Japanese Interpreter'
                          : getLensOption(activeVisionLens).bannerTitle}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {assistantIntent === 'receipt'
                        ? 'Upload or snap a Japanese receipt to read items & log to Expenses'
                        : assistantIntent === 'interpret_jp'
                          ? 'Tap JP Listen below to record spoken Japanese & get instant replies'
                          : getLensOption(activeVisionLens).bannerHint}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isPhotoIntent(assistantIntent) && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary !text-xs !px-3"
                    >
                      <Camera className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>Take / Upload Photo</span>
                    </button>
                  )}
                  {assistantIntent === 'interpret_jp' && !isRecording && (
                    <button
                      type="button"
                      onClick={() => void startVoiceRecording('interpret_jp')}
                      className="btn-primary !text-xs !px-3"
                    >
                      <Languages className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>Start JP Listen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      clearAssistantIntent();
                      setActiveVisionLens('default');
                    }}
                    aria-label="Dismiss active lens"
                    className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                </div>
              </div>
            )}

            {/* Messages Scroll Body */}
            <div
              ref={scrollContainerRef}
              className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-5 py-5 sm:py-6 space-y-6"
            >
              {messages.length === 0 ? (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <div className="w-9 h-9 rounded-[10px] bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-primary)] mb-2.5">
                      <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
                    </div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      Ask anything about your Osaka trip
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      Type, speak with your mic, listen to live Japanese speech, or drop a photo of a menu, train sign, or receipt.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Private to your account · Chats are never shared with classmates.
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
                            void sendMessage({ overrideText: prompt });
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
                <div className="space-y-6">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isStreamingThis =
                      !isUser && sending && streamingMsgId === msg.id;
                    const isLatestAssistant = !isUser && msg.id === latestAssistantId;
                    const cleanText = isUser
                      ? msg.text
                      : unwrapPossiblyMalformedJsonReply(msg.text);
                    const hasJapanese = !isUser && JAPANESE_CHAR_RE.test(cleanText);
                    const speechKey = `reply-jp-${msg.id}`;
                    const isSpeakingReply = speech.speakingId === speechKey;
                    const isCopied = copiedMsgId === msg.id;
                    const timeLabel = formatMessageTime(msg.createdAt);
                    const showFollowUps =
                      isLatestAssistant &&
                      !sending &&
                      Boolean(msg.followUps && msg.followUps.length > 0);

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex flex-col items-end gap-1.5">
                          <div
                            className="max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2"
                            style={{
                              backgroundColor: 'var(--ink-solid-bg)',
                              color: 'var(--ink-solid-fg)',
                            }}
                          >
                            {msg.imagePreviewUrl && (
                              <img
                                src={msg.imagePreviewUrl}
                                alt="Uploaded trip photo"
                                className="w-40 max-h-40 object-cover rounded-[8px] border border-black/15"
                              />
                            )}

                            {msg.audioDurationSec ? (
                              <div className="inline-flex items-center gap-2 text-xs font-medium">
                                {msg.voiceIntent === 'interpret_jp' ? (
                                  <Languages className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                                ) : (
                                  <Mic className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                                )}
                                <span>
                                  {msg.voiceIntent === 'interpret_jp'
                                    ? 'Japanese audio'
                                    : 'Voice message'}
                                </span>
                                <span className="opacity-70">·</span>
                                <span className="font-mono-data tabular-nums">
                                  {formatRecordingDuration(msg.audioDurationSec)}
                                </span>
                              </div>
                            ) : (
                              <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            )}
                          </div>
                        </div>
                      );
                    }

                    // Editorial Prose Assistant Reply (cleanly on surface, zero heavy box)
                    return (
                      <div key={msg.id} className="flex flex-col items-start gap-2.5">
                        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            Kansai AI
                          </span>
                          {timeLabel && (
                            <>
                              <span>·</span>
                              <span className="font-mono-data tabular-nums">{timeLabel}</span>
                            </>
                          )}
                        </div>

                        <div className="w-full text-[var(--text-primary)]">
                          <MessageContent content={cleanText} />
                          {isStreamingThis && !prefersReduced && (
                            <span
                              aria-hidden="true"
                              className="inline-block w-[2px] h-4 mt-1 align-middle bg-[var(--text-primary)] animate-pulse"
                            />
                          )}
                        </div>

                        {/* Per-Message Utility Strip */}
                        {!isStreamingThis && (
                          <div className="flex flex-wrap items-center gap-0.5 -ml-2">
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

                            {isLatestAssistant && !sending && (
                              <button
                                type="button"
                                onClick={handleRegenerateLatest}
                                className="btn-ghost !text-xs !px-2.5"
                                aria-label="Regenerate reply"
                              >
                                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />
                                <span>Regenerate</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* 1-Tap Executable App Actions (+ Multi-Action Apply All / Undo All) */}
                        {!isStreamingThis && msg.actions && msg.actions.length > 0 && (
                          <AssistantActionGroup
                            messageId={msg.id}
                            actions={msg.actions}
                            speech={speech}
                            onNavigateTab={onNavigateTab}
                            onCloseDrawer={closeAssistant}
                          />
                        )}

                        {/* Follow-up Suggestion Chips */}
                        {showFollowUps && msg.followUps && (
                          <div className="flex flex-wrap gap-1.5 w-full pt-0.5">
                            {msg.followUps.slice(0, 3).map((followUp) => (
                              <button
                                key={followUp}
                                type="button"
                                onClick={() => void sendMessage({ overrideText: followUp })}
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

              {/* Rotating Calm Thinking Indicator until first token arrives */}
              {sending && !streamingHasText && (
                <div
                  aria-live="polite"
                  aria-label="Trip Assistant is replying"
                  className="space-y-3 max-w-[90%] pt-1"
                >
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {THINKING_PHASES[thinkingStep]}
                  </p>
                  <div className="space-y-2">
                    <div className="h-2.5 w-3/4 rounded bg-[var(--bg-subtle)] animate-pulse" />
                    <div className="h-2.5 w-full rounded bg-[var(--bg-subtle)] animate-pulse" />
                    <div className="h-2.5 w-1/2 rounded bg-[var(--bg-subtle)] animate-pulse" />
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

            {/* Unified Single-Surface Auto-Growing Composer */}
            <footer className="px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--bg-elevated)] shrink-0 space-y-2">
              {composerError && (
                <div
                  role="alert"
                  className="surface-subtle px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs"
                >
                  <span style={{ color: 'var(--accent-urgent)' }} className="font-medium leading-relaxed">
                    {composerError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setComposerError(null)}
                    aria-label="Dismiss error"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                </div>
              )}

              {/* Attached Photo Thumbnail + 6 Monochrome Vision Lens Chips */}
              {attachedImage && !isRecording && (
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
                        Photo ready · {getLensOption(activeVisionLens).label}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Choose a lens below, then tap Send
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

                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Choose photo decoder lens"
                  >
                    {VISION_LENS_OPTIONS.map((opt) => {
                      const active = activeVisionLens === opt.lens;
                      return (
                        <button
                          key={opt.lens}
                          type="button"
                          disabled={sending}
                          onClick={() => setActiveVisionLens(opt.lens)}
                          aria-pressed={active}
                          className="min-h-[44px] px-3 rounded-[8px] border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--bg-active)',
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-primary)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-subtle)',
                                  borderColor: 'var(--border-default)',
                                  color: 'var(--text-secondary)',
                                }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Hidden Photo File Input (mobile rear camera + desktop file picker) */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleImageSelect(e)}
                className="sr-only"
                aria-label="Attach photo to translate"
              />

              {/* Cohesive Single-Surface Composer Box */}
              <div className="rounded-2xl border border-[var(--border-default)] focus-within:border-[var(--border-strong)] bg-[var(--bg-surface)] transition-colors">
                {isRecording ? (
                  /* Live 20-Bar Monochrome Voice Waveform Recording Bar */
                  <div className="p-3.5 space-y-3" aria-live="polite">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full bg-[var(--accent-urgent)] animate-pulse shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-[var(--text-primary)] truncate">
                          {recordingIntent === 'interpret_jp'
                            ? 'Listening to Japanese…'
                            : 'Recording question…'}
                        </span>
                      </div>
                      <span className="font-mono-data tabular-nums text-[var(--text-secondary)] shrink-0">
                        {formatRecordingDuration(recordingSec)} / 0:45
                      </span>
                    </div>

                    {/* 20-Bar Live Audio Amplitude Waveform */}
                    <div
                      className="h-10 px-2 rounded-[10px] bg-[var(--bg-subtle)] flex items-center justify-between gap-1"
                      role="img"
                      aria-label="Live microphone volume waveform"
                    >
                      {waveBars.map((level, i) => (
                        <span
                          key={i}
                          className="flex-1 rounded-full bg-[var(--text-primary)] transition-[height] duration-75"
                          style={{
                            height: `${Math.round(Math.max(12, Math.min(100, level * 100)))}%`,
                            opacity: Math.max(0.3, Math.min(1, level + 0.25)),
                          }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="btn-secondary !text-xs !px-3.5"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Cancel</span>
                      </button>

                      <button
                        type="button"
                        onClick={finishAndSendVoice}
                        className="btn-primary !text-xs !px-4"
                      >
                        <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
                        <span>
                          {recordingIntent === 'interpret_jp'
                            ? 'Translate Japanese'
                            : 'Send Voice'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleFormSubmit} className="p-2.5 space-y-1.5">
                    <div className="px-1.5">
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
                            : 'Ask about trains, Yen prices, schedule, or paste a photo…'
                        }
                        className="w-full min-h-[44px] py-2.5 bg-transparent border-0 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none scrollbar-none leading-snug max-h-[132px]"
                      />
                    </div>

                    {/* Bottom Toolbar Inside Composer */}
                    <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-1.5 pt-1">
                      <div className="flex items-center gap-0.5 sm:gap-1">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={sending}
                          aria-label="Attach menu or sign photo"
                          title="Attach photo (or paste with Ctrl+V)"
                          className="min-h-[44px] min-w-[44px] rounded-[10px] hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Camera className="w-4 h-4" strokeWidth={1.9} />
                        </button>

                        <button
                          type="button"
                          onClick={() => void startVoiceRecording('ask')}
                          disabled={sending}
                          aria-label="Record voice question"
                          title="Speak your question (EN / Tagalog / Bisaya / JP)"
                          className="min-h-[44px] min-w-[44px] rounded-[10px] hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Mic className="w-4 h-4" strokeWidth={1.9} />
                        </button>

                        <button
                          type="button"
                          onClick={() => void startVoiceRecording('interpret_jp')}
                          disabled={sending}
                          aria-label="Listen and translate live Japanese speech"
                          title="Listen to spoken Japanese & translate"
                          className={`min-h-[44px] min-w-[44px] sm:px-2.5 rounded-[10px] transition-colors inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 ${
                            assistantIntent === 'interpret_jp'
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <Languages className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                          <span className="hidden sm:inline">JP Listen</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 sm:gap-1.5">
                        <div
                          className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-0.5"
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
                                className="min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer"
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

                        {sending ? (
                          <button
                            type="button"
                            onClick={stopGenerating}
                            aria-label="Stop generating"
                            title="Stop generating"
                            className="btn-primary !min-w-[44px] !px-2.5 sm:!px-3 shrink-0"
                          >
                            <Square className="w-3.5 h-3.5 fill-current" strokeWidth={2} />
                          </button>
                        ) : (
                          <button
                            type="submit"
                            disabled={!inputText.trim() && !attachedImage}
                            aria-label="Send message"
                            className="btn-primary !min-w-[44px] !px-2.5 sm:!px-3 shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
                          </button>
                        )}
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
