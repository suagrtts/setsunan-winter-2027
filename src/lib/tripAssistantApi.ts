import type { AppTab } from '../data/tripData';
import type { ExpenseItem, PackingItem } from './store';
import { isSupabaseConfigured, supabase } from './supabase';

export interface AssistantImageInput {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl?: string;
}

export type AssistantAudioMimeType =
  | 'audio/wav'
  | 'audio/webm'
  | 'audio/mp4'
  | 'audio/ogg'
  | 'audio/mpeg';

export interface AssistantAudioInput {
  base64: string;
  mimeType: AssistantAudioMimeType;
  durationSec?: number;
}

export type AssistantVoiceIntent =
  | 'ask'
  | 'interpret_jp'
  | 'coach_presentation'
  | 'journal_recap'
  | 'generate_reflection'
  | 'pronunciation_coach';
export type AssistantVisionLens =
  | 'default'
  | 'appliance'
  | 'trash'
  | 'food_label'
  | 'meds'
  | 'train_sign';

export type AssistantAction =
  | {
      type: 'add_expense';
      label: string;
      title: string;
      amountJpy: number;
      category: ExpenseItem['category'];
      paymentMethod: ExpenseItem['paymentMethod'];
      spentDate?: string;
      notes?: string;
    }
  | {
      type: 'add_day_note';
      label: string;
      tripDay: string;
      title: string;
      timeSlot?: string;
      location?: string;
      notes?: string;
    }
  | {
      type: 'add_packing_item';
      label: string;
      title: string;
      category: PackingItem['category'];
      weightG: number;
      bag: PackingItem['bag'];
      isEssential?: boolean;
      note?: string;
    }
  | {
      type: 'navigate';
      label: string;
      tab: AppTab;
      dayId?: string;
    }
  | {
      type: 'speak_japanese';
      label: string;
      japanese: string;
      romaji?: string;
      english?: string;
    }
  | {
      type: 'toggle_checklist_item';
      label: string;
      itemKey: string;
      isDone: boolean;
    }
  | {
      type: 'update_flights';
      label: string;
      arrivalFlight?: string;
      arrivalTime?: string;
      departureFlight?: string;
      departureTime?: string;
    }
  | {
      type: 'post_group_message';
      label: string;
      tag: 'Flights' | 'Meetup' | 'Food' | 'Question' | 'General';
      body: string;
      flightInfo?: string;
    }
  | {
      type: 'create_group_split';
      label: string;
      title: string;
      paidByName: string;
      amountJpy: number;
      participants: string[];
      spentDate?: string;
      notes?: string;
    };

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  imagePreviewUrl?: string;
  audioDurationSec?: number;
  voiceIntent?: AssistantVoiceIntent;
  actions?: AssistantAction[];
  followUps?: string[];
  model?: string;
}

export type AssistantErrorCode =
  | 'MISSING_GEMINI_KEY'
  | 'FUNCTION_UNAVAILABLE'
  | 'UNAUTHORIZED'
  | 'OFFLINE'
  | 'ERROR';

export interface AssistantResponse {
  ok: boolean;
  reply?: string;
  actions?: AssistantAction[];
  followUps?: string[];
  model?: string;
  code?: AssistantErrorCode;
  error?: string;
  aborted?: boolean;
}

export type AssistantMode = 'fast' | 'detailed';

export interface AskTripAssistantParams {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  tripContext: string;
  image?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
  visionLens?: AssistantVisionLens;
  audio?: { base64: string; mimeType: AssistantAudioMimeType };
  voiceIntent?: AssistantVoiceIntent;
  targetPhrase?: string;
  activeTab?: AppTab;
  mode?: AssistantMode;
}

export interface StreamTripAssistantParams extends AskTripAssistantParams {
  signal?: AbortSignal;
  onDelta: (chunkText: string) => void;
}

/**
 * Unescapes a JSON string value starting right after its opening quote,
 * safely stopping at an unescaped closing quote OR end-of-input if truncated.
 */
function extractJsonStringField(raw: string, fieldName: string): string | null {
  const regex = new RegExp(`"${fieldName}"\\s*:\\s*"`);
  const match = regex.exec(raw);
  if (!match) return null;

  let i = match.index + match[0].length;
  let out = '';
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '"') break;
    if (ch === '\\') {
      if (i + 1 >= raw.length) break;
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 2;
      } else if (next === 'r') {
        out += '\r';
        i += 2;
      } else if (next === 't') {
        out += '\t';
        i += 2;
      } else if (next === '"' || next === '\\' || next === '/') {
        out += next;
        i += 2;
      } else if (next === 'u' && i + 5 < raw.length) {
        const hex = raw.slice(i + 2, i + 6);
        const code = parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
          i += 6;
        } else {
          i += 2;
        }
      } else {
        out += next;
        i += 2;
      }
    } else {
      out += ch;
      i += 1;
    }
  }
  return out.trim();
}

const KANSAI_META_MARKER = '<<<KANSAI_META>>>';

function stripKansaiMeta(text: string): string {
  const idx = text.indexOf(KANSAI_META_MARKER);
  if (idx !== -1) {
    return text.slice(0, idx).trim();
  }
  return text.replace(/<<<KANSAI_META>>>[\s\S]*$/i, '').trim();
}

/**
 * Defensive client-side safeguard: ensures students NEVER see raw
 * `{"reply":"...` JSON syntax or `<<<KANSAI_META>>>` markers.
 */
export function sanitizeAssistantReply(text: string): string {
  const trimmed = stripKansaiMeta(text ?? '');
  if (!trimmed) return '';

  const fenceStripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (fenceStripped.startsWith('{') && /"reply"\s*:/.test(fenceStripped)) {
    try {
      const parsed = JSON.parse(fenceStripped) as { reply?: unknown };
      if (typeof parsed?.reply === 'string' && parsed.reply.trim()) {
        return stripKansaiMeta(parsed.reply.trim());
      }
    } catch {
      const extracted = extractJsonStringField(fenceStripped, 'reply');
      if (extracted) return stripKansaiMeta(extracted);
    }
  }

  return trimmed;
}

/**
 * Compresses camera / gallery photos client-side (max 1280px, JPEG 0.82)
 * so uploads stay fast and quota-safe on Japanese mobile data.
 */
export async function compressImageForAi(file: File): Promise<AssistantImageInput> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPG, PNG, or WebP photo.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = dataUrl;
  });

  const maxDim = 1280;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallbackMime =
      file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
    const rawBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    return { base64: rawBase64, mimeType: fallbackMime, previewUrl: dataUrl };
  }

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
  const base64 = compressedUrl.includes(',') ? compressedUrl.split(',')[1] : compressedUrl;

  if (base64.length > 4_000_000) {
    const tighterUrl = canvas.toDataURL('image/jpeg', 0.65);
    const tighterBase64 = tighterUrl.includes(',') ? tighterUrl.split(',')[1] : tighterUrl;
    return { base64: tighterBase64, mimeType: 'image/jpeg', previewUrl: tighterUrl };
  }

  return {
    base64,
    mimeType: 'image/jpeg',
    previewUrl: compressedUrl,
  };
}

export async function askTripAssistant(
  params: AskTripAssistantParams
): Promise<AssistantResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      code: 'OFFLINE',
      error: 'You are offline right now. Reconnect to Wi-Fi or mobile data to ask the Trip Assistant.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'FUNCTION_UNAVAILABLE',
      error: 'Cloud assistant service is not connected in this environment.',
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke<AssistantResponse>('trip-assistant', {
      body: {
        messages: params.messages.slice(-12),
        tripContext: params.tripContext,
        image: params.image
          ? { base64: params.image.base64, mimeType: params.image.mimeType }
          : undefined,
        visionLens: params.visionLens,
        audio: params.audio
          ? { base64: params.audio.base64, mimeType: params.audio.mimeType }
          : undefined,
        voiceIntent: params.voiceIntent,
        targetPhrase: params.targetPhrase?.trim() || undefined,
        activeTab: params.activeTab,
        mode: params.mode ?? 'fast',
        stream: false,
      },
    });

    if (error) {
      const msg = (error.message ?? '').toLowerCase();
      if (msg.includes('401') || msg.includes('403') || msg.includes('unauthorized')) {
        return {
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Please sign in with an approved student account to use the Trip Assistant.',
        };
      }
      if (
        msg.includes('404') ||
        msg.includes('not found') ||
        msg.includes('failed to send a request') ||
        msg.includes('fetch')
      ) {
        return {
          ok: false,
          code: 'FUNCTION_UNAVAILABLE',
          error:
            'The Trip Assistant backend function has not been deployed to Supabase yet.',
        };
      }
      return {
        ok: false,
        code: 'ERROR',
        error: error.message || 'Could not reach the Trip Assistant right now.',
      };
    }

    if (!data) {
      return {
        ok: false,
        code: 'FUNCTION_UNAVAILABLE',
        error: 'Empty response from Trip Assistant service.',
      };
    }

    if (!data.ok) {
      return {
        ok: false,
        code: data.code ?? 'ERROR',
        error: data.error ?? 'Trip Assistant could not answer right now.',
      };
    }

    return {
      ok: true,
      reply: sanitizeAssistantReply(data.reply ?? ''),
      actions: Array.isArray(data.actions) ? data.actions : [],
      followUps: Array.isArray(data.followUps) ? data.followUps : [],
      model: data.model ?? 'gemini-helium',
    };
  } catch {
    return {
      ok: false,
      code: 'FUNCTION_UNAVAILABLE',
      error: 'Could not connect to the Trip Assistant backend right now.',
    };
  }
}

interface StreamSseEvent {
  type?: 'delta' | 'done' | 'error';
  text?: string;
  actions?: AssistantAction[];
  followUps?: string[];
  model?: string;
  code?: AssistantErrorCode;
  error?: string;
}

/**
 * Streams live SSE text chunks from `trip-assistant` while staying 100%
 * backwards-compatible with non-streaming JSON responses and clean AbortSignal cancellation.
 */
export async function streamTripAssistant(
  params: StreamTripAssistantParams
): Promise<AssistantResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      code: 'OFFLINE',
      error:
        'You are offline right now. Reconnect to Wi-Fi or mobile data to ask the Trip Assistant.',
    };
  }

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

  if (!isSupabaseConfigured || !supabase || !supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      code: 'FUNCTION_UNAVAILABLE',
      error: 'Cloud assistant service is not connected in this environment.',
    };
  }

  let accumulatedReply = '';
  let insideMetaBlock = false;
  let actions: AssistantAction[] = [];
  let followUps: string[] = [];
  let model = 'gemini-helium';

  const emitCleanDelta = (chunk: string) => {
    if (!chunk || insideMetaBlock) return;
    const prev = accumulatedReply;
    const combined = prev + chunk;
    const markerIdx = combined.indexOf(KANSAI_META_MARKER);
    if (markerIdx !== -1) {
      insideMetaBlock = true;
      const safeSlice = combined.slice(prev.length, markerIdx);
      if (safeSlice) {
        accumulatedReply += safeSlice;
        params.onDelta(safeSlice);
      }
      return;
    }
    accumulatedReply = combined;
    params.onDelta(chunk);
  };

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const accessToken = session?.access_token;
    if (!accessToken) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Please sign in with an approved student account to use the Trip Assistant.',
      };
    }

    const response = await fetch(`${supabaseUrl}/functions/v1/trip-assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        messages: params.messages.slice(-12),
        tripContext: params.tripContext,
        image: params.image
          ? { base64: params.image.base64, mimeType: params.image.mimeType }
          : undefined,
        visionLens: params.visionLens,
        audio: params.audio
          ? { base64: params.audio.base64, mimeType: params.audio.mimeType }
          : undefined,
        voiceIntent: params.voiceIntent,
        targetPhrase: params.targetPhrase?.trim() || undefined,
        activeTab: params.activeTab,
        mode: params.mode ?? 'fast',
        stream: true,
      }),
      signal: params.signal,
    });

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Please sign in with an approved student account to use the Trip Assistant.',
      };
    }

    if (response.status === 404) {
      return {
        ok: false,
        code: 'FUNCTION_UNAVAILABLE',
        error: 'The Trip Assistant backend function has not been deployed to Supabase yet.',
      };
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();

    // Live SSE streaming path
    if (contentType.includes('text/event-stream') && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processEventBlock = (block: string): AssistantResponse | null => {
        const lines = block.split(/\r?\n/);
        const dataLines = lines
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) return null;

        const rawPayload = dataLines.join('\n');
        if (!rawPayload || rawPayload === '[DONE]') return null;

        let evt: StreamSseEvent;
        try {
          evt = JSON.parse(rawPayload) as StreamSseEvent;
        } catch {
          return null;
        }

        if (evt.type === 'delta' && typeof evt.text === 'string' && evt.text.length > 0) {
          emitCleanDelta(evt.text);
        } else if (evt.type === 'done') {
          if (Array.isArray(evt.actions)) actions = evt.actions;
          if (Array.isArray(evt.followUps)) followUps = evt.followUps;
          if (typeof evt.model === 'string' && evt.model) model = evt.model;
        } else if (evt.type === 'error') {
          return {
            ok: false,
            code: evt.code ?? 'ERROR',
            error: evt.error ?? 'Trip Assistant could not answer right now.',
          };
        }
        return null;
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let splitIdx = buffer.search(/\r?\n\r?\n/);
        while (splitIdx !== -1) {
          const sepLen = buffer.slice(splitIdx).startsWith('\r\n\r\n') ? 4 : 2;
          const block = buffer.slice(0, splitIdx);
          buffer = buffer.slice(splitIdx + sepLen);
          const errorResult = processEventBlock(block);
          if (errorResult) return errorResult;
          splitIdx = buffer.search(/\r?\n\r?\n/);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        const errorResult = processEventBlock(buffer);
        if (errorResult) return errorResult;
      }

      const finalReply = sanitizeAssistantReply(accumulatedReply);
      if (!finalReply) {
        return {
          ok: false,
          code: 'ERROR',
          error: 'No reply was received. Please try asking again.',
        };
      }

      return {
        ok: true,
        reply: finalReply,
        actions,
        followUps,
        model,
      };
    }

    // Backwards-compatible JSON path (MISSING_GEMINI_KEY, older Edge Function, or structured JSON)
    let jsonData: AssistantResponse | null = null;
    try {
      jsonData = (await response.json()) as AssistantResponse;
    } catch {
      jsonData = null;
    }

    if (!response.ok && (!jsonData || jsonData.ok !== false)) {
      return {
        ok: false,
        code: response.status === 404 ? 'FUNCTION_UNAVAILABLE' : 'ERROR',
        error: `Trip Assistant returned HTTP ${response.status}. Please try again.`,
      };
    }

    if (!jsonData) {
      return {
        ok: false,
        code: 'FUNCTION_UNAVAILABLE',
        error: 'Empty response from Trip Assistant service.',
      };
    }

    if (!jsonData.ok) {
      return {
        ok: false,
        code: jsonData.code ?? 'ERROR',
        error: jsonData.error ?? 'Trip Assistant could not answer right now.',
      };
    }

    const cleanReply = sanitizeAssistantReply(jsonData.reply ?? '');
    if (cleanReply) {
      params.onDelta(cleanReply);
    }

    return {
      ok: true,
      reply: cleanReply,
      actions: Array.isArray(jsonData.actions) ? jsonData.actions : [],
      followUps: Array.isArray(jsonData.followUps) ? jsonData.followUps : [],
      model: jsonData.model ?? 'gemini-helium',
    };
  } catch (err) {
    if (
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError') ||
      params.signal?.aborted
    ) {
      return {
        ok: true,
        reply: sanitizeAssistantReply(accumulatedReply),
        actions: [],
        followUps: [],
        model,
        aborted: true,
      };
    }

    return {
      ok: false,
      code: 'FUNCTION_UNAVAILABLE',
      error: 'Could not connect to the Trip Assistant backend right now.',
    };
  }
}
