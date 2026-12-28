import type { AppTab } from '../data/tripData';
import type { ExpenseItem, PackingItem } from './store';
import { isSupabaseConfigured, supabase } from './supabase';

export interface AssistantImageInput {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl?: string;
}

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
    };

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  imagePreviewUrl?: string;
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
}

export type AssistantMode = 'fast' | 'detailed';

export interface AskTripAssistantParams {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  tripContext: string;
  image?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
  activeTab?: AppTab;
  mode?: AssistantMode;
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

/**
 * Defensive client-side safeguard: ensures students NEVER see raw
 * `{"reply":"...` JSON syntax even if a server reply was truncated mid-stream.
 */
export function sanitizeAssistantReply(text: string): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';

  const fenceStripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (fenceStripped.startsWith('{') && /"reply"\s*:/.test(fenceStripped)) {
    try {
      const parsed = JSON.parse(fenceStripped) as { reply?: unknown };
      if (typeof parsed?.reply === 'string' && parsed.reply.trim()) {
        return parsed.reply.trim();
      }
    } catch {
      const extracted = extractJsonStringField(fenceStripped, 'reply');
      if (extracted) return extracted;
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
        activeTab: params.activeTab,
        mode: params.mode ?? 'fast',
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
