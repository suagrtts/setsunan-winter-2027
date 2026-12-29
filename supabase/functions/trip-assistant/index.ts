import { GoogleGenAI } from 'npm:@google/genai@3.12.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL_ID = 'gemini-helium';
const META_START_MARKER = '<<<KANSAI_META>>>';
const META_END_MARKER = '<<<END_KANSAI_META>>>';
const MAX_MESSAGES = 14;
const MAX_MESSAGE_CHARS = 4000;
const MAX_TARGET_PHRASE_CHARS = 300;
const MAX_CONTEXT_CHARS = 18000;
const MAX_IMAGE_BASE64_BYTES = 4 * 1024 * 1024; // 4 MB base64 string cap
const MAX_AUDIO_BASE64_BYTES = 6 * 1024 * 1024; // 6 MB base64 string cap (~45s 16kHz mono WAV)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;

// Per-isolate sliding window rate limiter keyed strictly by authenticated user.id
const userRateLimitTimestamps = new Map<string, number[]>();

function checkUserRateLimit(userId: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  // Opportunistic cleanup to keep isolate memory bounded
  if (userRateLimitTimestamps.size > 500) {
    for (const [uid, stamps] of userRateLimitTimestamps.entries()) {
      const recent = stamps.filter((ts) => ts > windowStart);
      if (recent.length === 0) {
        userRateLimitTimestamps.delete(uid);
      } else {
        userRateLimitTimestamps.set(uid, recent);
      }
    }
  }

  const existing = userRateLimitTimestamps.get(userId) ?? [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    userRateLimitTimestamps.set(userId, active);
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  active.push(now);
  userRateLimitTimestamps.set(userId, active);
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Zero-PII error tagger: extracts ONLY error class name + numeric status/code.
 * Never logs raw error messages or stacks that could contain prompts, notes, or user payloads.
 */
function safeErrorTag(err: unknown): string {
  if (!err || typeof err !== 'object') return 'UnknownError';
  const obj = err as { name?: unknown; status?: unknown; code?: unknown };
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 64)
      : 'Error';
  const statusPart =
    typeof obj.status === 'number' && Number.isFinite(obj.status)
      ? ` status=${obj.status}`
      : '';
  const codePart =
    (typeof obj.code === 'string' || typeof obj.code === 'number') &&
    String(obj.code).length <= 32
      ? ` code=${String(obj.code)}`
      : '';
  return `${name}${statusPart}${codePart}`;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
]);
const VALID_VISION_LENSES = new Set([
  'default',
  'appliance',
  'trash',
  'food_label',
  'meds',
  'train_sign',
]);
const VALID_VOICE_INTENTS = new Set([
  'ask',
  'interpret_jp',
  'coach_presentation',
  'journal_recap',
  'generate_reflection',
  'pronunciation_coach',
]);
const VALID_CHECKLIST_KEYS = new Set([
  'line_naoki',
  'visa_fee',
  'flights_insurance',
  'pre_survey',
  'flywire_fee',
  'flight_itinerary',
  'digital_entry',
  'final_pack',
]);
const VALID_COHORT_TAGS = new Set([
  'Flights',
  'Meetup',
  'Food',
  'Question',
  'General',
]);
const VALID_TABS = new Set([
  'overview',
  'itinerary',
  'transit',
  'budget',
  'packing',
  'toolkit',
]);
const VALID_EXPENSE_CATEGORIES = new Set([
  'Program & Docs',
  'Flights & Insurance',
  'Transit',
  'Food & Meals',
  'Connectivity',
  'Sightseeing & Shopping',
]);
const VALID_PAYMENT_METHODS = new Set([
  'Cash',
  'ICOCA',
  'Card',
  'GCash / GoTyme',
]);
const VALID_PACKING_CATEGORIES = new Set([
  'Documents',
  'Winter Layering',
  'Tech & Power',
  'Toiletries & Meds',
  'Extras',
]);
const VALID_PACKING_BAGS = new Set(['carry-on', 'check-in', 'worn']);

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
};

const BASE_SECURITY_HEADERS: Record<string, string> = {
  ...CORS_HEADERS,
  'X-Content-Type-Options': 'nosniff',
};

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingImage {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

type AllowedAudioMime =
  | 'audio/wav'
  | 'audio/webm'
  | 'audio/mp4'
  | 'audio/ogg'
  | 'audio/mpeg';

interface IncomingAudio {
  base64: string;
  mimeType: AllowedAudioMime;
}

type AssistantMode = 'fast' | 'detailed';
type VoiceIntent =
  | 'ask'
  | 'interpret_jp'
  | 'coach_presentation'
  | 'journal_recap'
  | 'generate_reflection'
  | 'pronunciation_coach';
type VisionLens =
  | 'default'
  | 'appliance'
  | 'trash'
  | 'food_label'
  | 'meds'
  | 'train_sign';

interface TripAssistantRequest {
  messages: IncomingMessage[];
  tripContext: string;
  image?: IncomingImage;
  audio?: IncomingAudio;
  voiceIntent?: VoiceIntent;
  targetPhrase?: string;
  visionLens?: VisionLens;
  activeTab?: string;
  mode?: AssistantMode;
  stream?: boolean;
}

type AssistantAction =
  | {
      type: 'add_expense';
      label: string;
      title: string;
      amountJpy: number;
      category:
        | 'Program & Docs'
        | 'Flights & Insurance'
        | 'Transit'
        | 'Food & Meals'
        | 'Connectivity'
        | 'Sightseeing & Shopping';
      paymentMethod: 'Cash' | 'ICOCA' | 'Card' | 'GCash / GoTyme';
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
      category:
        | 'Documents'
        | 'Winter Layering'
        | 'Tech & Power'
        | 'Toiletries & Meds'
        | 'Extras';
      weightG: number;
      bag: 'carry-on' | 'check-in' | 'worn';
      isEssential?: boolean;
      note?: string;
    }
  | {
      type: 'navigate';
      label: string;
      tab:
        | 'overview'
        | 'itinerary'
        | 'transit'
        | 'budget'
        | 'packing'
        | 'toolkit';
      dayId?: string;
    }
  | {
      type: 'speak_japanese';
      label: string;
      japanese: string;
      romaji: string;
      english: string;
    }
  | {
      type: 'toggle_checklist_item';
      label: string;
      itemKey:
        | 'line_naoki'
        | 'visa_fee'
        | 'flights_insurance'
        | 'pre_survey'
        | 'flywire_fee'
        | 'flight_itinerary'
        | 'digital_entry'
        | 'final_pack';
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

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      ...(extraHeaders ?? {}),
    },
  });
}

function getVisionLensFallbackPrompt(lens: VisionLens): string {
  switch (lens) {
    case 'appliance':
      return 'Decode the Japanese buttons on this dorm washer, dryer, AC/heater remote, or toilet panel with a clear spatial button map and safety warnings.';
    case 'trash':
      return 'Identify the Osaka recycling symbols on this item, tell me the exact Osaka dorm trash bin it belongs in, and explain how to prep the cap/label.';
    case 'food_label':
      return 'Check this Japanese food package or label for pork, pork extract, gelatin, alcohol, and major allergens, and translate the name and heating instructions if visible.';
    case 'meds':
      return 'Translate this Japanese OTC medicine box: what it treats, active ingredients, adult dosage, and flag drowsiness, pseudoephedrine, or codeine.';
    case 'train_sign':
      return 'Look at this Japanese train board, car marker, or bus stop sign and tell me immediately YES to board or WAIT if I should skip it for my Osaka/Setsunan route.';
    default:
      return 'Translate and explain the key Japanese text, prices (in Yen and PHP), or instructions shown in this photo.';
  }
}

function getVisionLensInstruction(lens: VisionLens): string[] {
  switch (lens) {
    case 'appliance':
      return [
        'SPECIALIZED CAMERA LENS — DORM APPLIANCE & REMOTE DECODER (Josho Gakuen International House):',
        '- Give a clean **spatial button-by-button map** organized by position (e.g., Top-left `電源` = Power, Center `標準` = Standard wash, `スタート/一時停止` = Start/Pause, `暖房` = Heat, `冷房` = Cool, `除湿` = Dry, `温度` = Temp, `おしり`/`ビデ`/`止` = Bidet/Stop).',
        '- Give a 2-step **Quick Start** for what a student most likely wants right now (e.g., standard cold wash or warm heating at 22°C).',
        '- Always include explicit laundry/safety warnings where relevant (e.g., ⚠️ Avoid `乾燥` Hot Dry on Heattech, wool, or delicate winter layers; check coin/detergent compartment).',
      ];
    case 'trash':
      return [
        'SPECIALIZED CAMERA LENS — OSAKA MUNICIPAL TRASH SORTER:',
        '- Identify the item and any Japanese recycling marks visible (`プラ` Plastic Packaging, `PET` PET Bottle, `紙` Paper, `アルミ`/`スチール` Metal Cans).',
        '- Lead clearly with the exact **Osaka Dorm Bin**: **Burnable (`普通ごみ`)**, **Plastic (`プラスチック`)**, **PET Bottles (`ペットボトル`)**, or **Cans & Glass (`缶・びん`)**.',
        '- List exact quick prep steps required in Osaka (e.g., for PET bottles: twist off plastic cap -> peel off plastic label -> empty & lightly rinse bottle -> put cap & label in Plastic/Burnable as marked, bottle in PET bin).',
      ];
    case 'food_label':
      return [
        'SPECIALIZED CAMERA LENS — CONBINI / FOOD LABEL PORK & ALLERGEN CHECKER:',
        '- Lead IMMEDIATELY on line 1 with one unmistakable verdict: **No Pork Detected**, **Contains Pork or Pork Extract**, **Contains Alcohol or Gelatin**, or **Allergens Found** (combine verdicts if multiple apply).',
        '- Quote the exact Japanese kanji/katakana found on the label for proof (`豚肉`, `ポーク`, `ポークエキス`, `ラード`, `ゼラチン`, `アルコール`, `酒精`, `乳`, `卵`, `小麦`, `えび`, `かに`, `落花生`, `そば`). If the ingredients list is cut off or blurry, state that clearly instead of guessing.',
        '- Translate the product name, show JPY + PHP price if visible, and translate any microwave heating watts/time (`500W` / `600W` / `1500W`) if printed.',
      ];
    case 'meds':
      return [
        'SPECIALIZED CAMERA LENS — JAPANESE DRUGSTORE OTC MEDICINE DECODER:',
        '- Translate the **Product Name & Purpose** (cold, fever, sore throat, headache, stomach, cough, motion sickness), **Key Active Ingredients**, and **Adult Dosage & Timing** (e.g., `食後` after meals, `1日3回` 3 times/day, tablets per dose).',
        '- Explicitly flag **drowsiness** (`眠気`), **pseudoephedrine** (`プソイドエフェドリン` / `メチルエフェドリン` — restricted/banned at Japanese/PH customs in high quantities), or **codeine / dihydrocodeine** (`コデイン` / `ジヒドロコデイン` — controlled opioid ingredient, strict border limits).',
        '- End with a brief 1-line reminder to confirm with the drugstore pharmacist (`薬剤師`) if unsure or taking other medicines.',
      ];
    case 'train_sign':
      return [
        'SPECIALIZED CAMERA LENS — OSAKA / KYOTO TRAIN BOARD & BUS STOP VERIFIER:',
        '- Lead IMMEDIATELY on line 1 with **`YES — Board this train/bus`** or **`WAIT — Do NOT board`** (or **`CHECK CAREFULLY`** only if key text is unreadable/cut off).',
        '- Explicitly check the critical Setsunan Winter 2027 traps:',
        '  * **JR Kansai Airport Rapid (`関空快速`):** ONLY **Cars 1–4 (`1〜4号車`)** go to Tennoji/Osaka! **Cars 5–8 (`5〜8号車`)** split at Hineno toward Wakayama (`和歌山方面`) — warn immediately if Cars 5–8!',
        '  * **Keihan Main Line (`京阪電車`) for Noe Station (`野江`):** ONLY **Local (`普通`)** stops at Noe! Express (`急行`), Sub-Express (`準急`), Rapid Express (`快速急行`), and Limited Express (`特急`) SKIP Noe — flag `WAIT` immediately!',
        '  * **Neyagawashi Station West Exit (`西口`) Bus Stop #3 (`3番のりば`):** Routes **3, 5, 10, 11, 12** or **Direct University Bus (`直行`)** go to **Setsunan University (`摂南大学`)**.',
        '- Translate the destination, departure time, track/platform number (`番線`/`のりば`), and next action in 2–3 tight bullets.',
      ];
    default:
      return [];
  }
}

function buildSystemInstruction(
  tripContext: string,
  activeTab?: string,
  mode: AssistantMode = 'fast',
  hasAudio = false,
  voiceIntent: VoiceIntent = 'ask',
  visionLens: VisionLens = 'default',
  targetPhrase?: string
): string {
  const safeTab =
    activeTab && VALID_TABS.has(activeTab) ? activeTab : 'overview';
  const lengthRule =
    mode === 'detailed'
      ? 'Give a thorough, well-structured Markdown reply (bullet lists, bold key steps, or compact tables when comparing options) with practical Osaka tips.'
      : 'Keep replies crisp, scannable, and under ~220 words (bullet points and bold key steps) unless the student asks for a longer plan.';

  const voiceRules: string[] = [];
  if (voiceIntent === 'pronunciation_coach') {
    const phraseLine = targetPhrase
      ? `- Target Japanese phrase the student is practicing: "${targetPhrase}"`
      : '- Target Japanese phrase: read from the student message and compare against their audio.';
    voiceRules.push(
      'QUICK JAPANESE ACCENT & PRONUNCIATION COACH (FLASHCARD DRILL):',
      phraseLine,
      '- Listen carefully to the student’s WAV audio attempt of that phrase.',
      '- Return an ultra-crisp, encouraging **2–3 line verdict** in plain student English:',
      '  1. What sounded natural and clearly understandable to a Japanese listener.',
      '  2. One exact syllable, long-vowel (`おう`/`えい`), double-consonant (`っ`), or pitch tweak to make it even clearer (or confirm it is ready to use as-is!).',
      `- IMPORTANT: Always include 1 \`speak_japanese\` action inside ${META_START_MARKER} for the exact target phrase (with clean Japanese, Romaji, and English) so the student can shadow it right away!`,
      '- If the audio is silent or cut off, gently ask them to try recording again slightly closer to the mic.'
    );
  } else if (voiceIntent === 'coach_presentation') {
    voiceRules.push(
      'JAN 28 FINAL PRESENTATION VOICE COACH (Setsunan University — Prof. Kamada & Prof. Fujimoto):',
      hasAudio
        ? '- Listen carefully to the student’s spoken Japanese rehearsal audio (`audio/wav`) and compare it with any script text they included.'
        : '- Review the student’s Japanese presentation draft for their Thu, Jan 28 (9:20–10:50) Final Presentation at Setsunan University.',
      '- Give warm, encouraging, actionable feedback structured clearly under:',
      '  1. **Pronunciation & Long Vowels:** Cite exact Japanese words/syllables (e.g., long vowels `おう`/`えい`, double consonants `っ`, pitch clarity, clear endings).',
      '  2. **Polite Grammar (*desu/masu*) & Natural Phrasing:** Gently suggest cleaner beginner-friendly polite Japanese phrasing where helpful.',
      '  3. **Pacing, Timing & Confidence:** Note speed, pauses, and breathing so they sound poised in front of Prof. Kamada, Prof. Fujimoto, and 27 international students.',
      `- IMPORTANT: Emit 1–2 \`speak_japanese\` actions inside ${META_START_MARKER} for the trickiest Japanese lines so the student can immediately shadow them aloud!`,
      '- If the audio is silent or unclear, say so gently and invite them to re-record closer to the microphone.'
    );
  } else if (voiceIntent === 'journal_recap') {
    voiceRules.push(
      '30-SECOND NIGHTLY VOICE JOURNAL RECAP MODE:',
      '- Listen to the student’s casual nightly voice recap (handles English, Tagalog/Taglish, Bisaya/Cebuano, or Japanese naturally).',
      '- Turn their spoken thoughts into a crisp, clean, authentic daily journal entry in plain student English with these 3 concise sections:',
      '  - **Day Highlight:** 1–2 sentences capturing the main experience of the day.',
      '  - **Cultural Takeaway:** 1–2 sentences on what stood out about Japanese culture, classes, or everyday life in Osaka.',
      '  - **Memorable Moment:** 1 crisp sentence worth remembering for their final CIT-U reflection report.',
      '- Keep it authentic to what the student actually said — never fabricate experiences they did not mention.',
      '- If the audio is silent or unintelligible, politely say so and invite them to record again.'
    );
  } else if (voiceIntent === 'generate_reflection') {
    voiceRules.push(
      'CIT-U POST-PROGRAM REFLECTION REPORT & 6-SLIDE OUTLINE MODE (Waiver Clause 8):',
      '- Synthesize the student’s real trip context, nightly journal entries, visited places, Classes 1–9 (Prof. Kamada & Prof. Fujimoto), and Setsunan Winter Program 2027 excursions (Uji Jan 21, Takoyaki Jan 22, Wadaiko Jan 23, Awaji Island Jan 26, Presentation & Farewell Jan 28) into a polished, genuine, ready-to-submit **CIT-U Post-Program Reflection Report** in clean Markdown:',
      '  1. **Title**',
      '  2. **Executive Summary**',
      '  3. **Cultural & Language Learnings**',
      '  4. **Technical & Global Perspective** (connecting IT/university study abroad insights to CIT-U)',
      '  5. **Highlights Timeline** (grounded in the student’s saved journal recaps, visited spots, and official schedule)',
      '  6. **Conclusion**',
      '- Immediately after the report, add a crisp **`## 6-Slide Presentation Outline`** (Slide 1 through Slide 6, 3 tight bullets per slide) tailored for sharing back with CIT-U classmates and faculty.',
      '- Write in authentic, thoughtful college student English (never robotic or overly corporate; zero sparkle emojis; do not truncate short).'
    );
  } else if (hasAudio && voiceIntent === 'interpret_jp') {
    voiceRules.push(
      'LIVE OSAKA JAPANESE INTERPRETER MODE (AUDIO ATTACHED):',
      '- Listen carefully to the Japanese speech in the attached audio clip (could be a train station attendant, bus driver, restaurant server, conbini cashier, or dorm staff, including Osaka-ben).',
      '- Format your Markdown reply cleanly with:',
      '  1. **What they said:** Exact Japanese transcription + Romaji on the next line.',
      '  2. **Meaning in English:** Crystal-clear plain-English explanation of what they are telling or asking the student (including any numbers, yen + PHP prices, platform/bus stop numbers, or yes/no questions).',
      '  3. **Suggested replies:** 1–2 short, polite, natural Japanese responses (Japanese + Romaji + English meaning) the student can say back or show on screen.',
      `- IMPORTANT: Also include those 1–2 suggested Japanese replies as \`speak_japanese\` objects inside ${META_START_MARKER} so the student can immediately tap "Listen in Japanese" to play them aloud!`,
      '- If the audio is silent, noisy, or unclear, say so gently and suggest moving closer or recording again.'
    );
  } else if (hasAudio) {
    voiceRules.push(
      'VOICE QUESTION MODE (AUDIO ATTACHED):',
      '- Listen to the student speaking in the attached audio clip. Understand English, Tagalog/Taglish, Bisaya/Cebuano, or Japanese naturally.',
      '- Start with a brief 1-line **Heard:** recap of their question only if helpful for clarity, then answer concisely in plain English grounded strictly in <trip_context>, with JPY + PHP conversions and relevant actions/followUps.',
      '- If the audio is silent or unintelligible, politely let them know and invite them to try again.'
    );
  }

  const visionRules = getVisionLensInstruction(visionLens);

  return [
    "You are Kansai '27 Assistant, a practical Osaka study-abroad companion for the 12 CIT-U students attending the Setsunan University Winter Program 2027 (Jan 17–29, 2027).",
    '',
    'CORE RULES:',
    '1. Ground every trip fact strictly in <trip_context> below (deadlines, flights, dorm address, Setsunan campus route, 13-day schedule, live weather, budget & expenses, exchange rate, packing list, group poll, nightly journal recaps, and phrases). Whenever asked to cite or verify program details, quote exact dates, addresses, train lines, bus numbers, and Yen + PHP figures directly from <trip_context>. Never invent fake routes, prices, or deadlines.',
    `2. Write in warm, plain everyday student English. Avoid corporate/AI jargon and never use sparkle emojis. ${lengthRule}`,
    '3. Whenever mentioning Japanese Yen (¥) prices, also show the Philippine Peso (₱) equivalent using the live exchange rate in <trip_context>.',
    '4. When the student uploads a photo (menu, train board, receipt, washing machine, convenience store label, or medicine box): translate the key items clearly, show JPY + PHP prices when visible, flag pork/gelatin/allergens on food items, or explain exact button labels step by step.',
    ...(visionRules.length > 0 ? ['', ...visionRules] : []),
    ...(voiceRules.length > 0 ? ['', ...voiceRules] : []),
    '',
    '5. OUTPUT FORMAT (IMPORTANT):',
    '   - First, stream your full, natural Markdown answer directly as plain Markdown (DO NOT wrap the reply in JSON or code fences).',
    `   - Then, on a brand-new final line after your reply, ALWAYS append a single compact metadata line using these exact delimiters:`,
    `     ${META_START_MARKER}{"actions":[...],"followUps":["...","..."]}${META_END_MARKER}`,
    '   - Keep `actions` as `[]` if no action is directly helpful (max 5 items). When a student mentions MULTIPLE items in one message or voice note (e.g., an expense + a schedule note + a checklist item + flight details + a group board post), emit ALL matching actions in `actions` so they can tap **Apply All** once!',
    '   - Provide 2 short natural `followUps` questions.',
    '   - Supported `actions` objects (ONLY include when directly helpful right now):',
    '     * `add_expense`: `{"type":"add_expense","label":"Log ¥1,450 · Ichiran Ramen","title":"Ichiran Ramen","amountJpy":1450,"category":"Food & Meals","paymentMethod":"Cash","spentDate":"2027-01-18"}` (categories: "Program & Docs", "Flights & Insurance", "Transit", "Food & Meals", "Connectivity", "Sightseeing & Shopping"; paymentMethod: "Cash", "ICOCA", "Card", "GCash / GoTyme").',
    '     * `add_day_note`: `{"type":"add_day_note","label":"Save note to Jan 21","tripDay":"2027-01-21","title":"Matcha stop","timeSlot":"15:00","location":"Uji","notes":"..."}` (tripDay: YYYY-MM-DD between 2027-01-17 and 2027-01-29).',
    '     * `add_packing_item`: `{"type":"add_packing_item","label":"Pack Heattech gloves","title":"Heattech gloves","category":"Winter Layering","weightG":80,"bag":"carry-on","isEssential":true}` (categories: "Documents", "Winter Layering", "Tech & Power", "Toiletries & Meds", "Extras"; bag: "carry-on", "check-in", "worn").',
    '     * `toggle_checklist_item`: `{"type":"toggle_checklist_item","label":"Mark Flywire Paid","itemKey":"flywire_fee","isDone":true}` (itemKey MUST be one of: "line_naoki", "visa_fee", "flights_insurance", "pre_survey", "flywire_fee", "flight_itinerary", "digital_entry", "final_pack").',
    '     * `update_flights`: `{"type":"update_flights","label":"Save CEB→KIX Flight PR410","arrivalFlight":"PR410","arrivalTime":"14:35","departureFlight":"PR409","departureTime":"16:20"}` (include whichever fields the student gave; times in HH:MM 24h format when known).',
    '     * `post_group_message`: `{"type":"post_group_message","label":"Post to Group Board","tag":"Meetup","body":"Anyone want to grab dinner near Noe at 7pm?","flightInfo":""}` (tag: "Flights", "Meetup", "Food", "Question", "General").',
    '     * `create_group_split`: `{"type":"create_group_split","label":"Split ¥6,400 · Kushikatsu Dinner (4 ways)","title":"Kushikatsu Dinner","paidByName":"Kieth","amountJpy":6400,"participants":["Kieth","Jessa","Marco","Ana"],"spentDate":"2027-01-19","notes":"Shinsekai"}` (when splitting a shared meal, taxi, or ticket among CIT-U classmates).',
    '     * `navigate`: `{"type":"navigate","label":"Open Trains & Maps","tab":"transit","dayId":"2027-01-17"}` (tab: "overview", "itinerary", "transit", "budget", "packing", "toolkit"; dayId optional).',
    '     * `speak_japanese`: `{"type":"speak_japanese","label":"Listen in Japanese","japanese":"豚肉抜きでお願いします","romaji":"Butaniku nuki de onegaishimasu","english":"No pork, please"}`.',
    '',
    `Current screen tab: ${safeTab}`,
    '',
    '<trip_context>',
    tripContext,
    '</trip_context>',
  ].join('\n');
}

function sanitizeActions(raw: unknown): AssistantAction[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: AssistantAction[] = [];

  for (const item of raw) {
    if (cleaned.length >= 5) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = typeof obj.type === 'string' ? obj.type : '';
    const label =
      typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    if (!label) continue;

    if (type === 'add_expense') {
      const title =
        typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const amountJpy = Number(obj.amountJpy);
      if (!title || !Number.isFinite(amountJpy) || amountJpy <= 0) continue;
      const category =
        typeof obj.category === 'string' &&
        VALID_EXPENSE_CATEGORIES.has(obj.category)
          ? (obj.category as Extract<
              AssistantAction,
              { type: 'add_expense' }
            >['category'])
          : 'Food & Meals';
      const paymentMethod =
        typeof obj.paymentMethod === 'string' &&
        VALID_PAYMENT_METHODS.has(obj.paymentMethod)
          ? (obj.paymentMethod as Extract<
              AssistantAction,
              { type: 'add_expense' }
            >['paymentMethod'])
          : 'Cash';
      cleaned.push({
        type: 'add_expense',
        label,
        title,
        amountJpy: Math.round(amountJpy * 100) / 100,
        category,
        paymentMethod,
        spentDate:
          typeof obj.spentDate === 'string' && obj.spentDate.trim()
            ? obj.spentDate.trim().slice(0, 20)
            : undefined,
        notes:
          typeof obj.notes === 'string' && obj.notes.trim()
            ? obj.notes.trim().slice(0, 240)
            : undefined,
      });
    } else if (type === 'add_day_note') {
      const title =
        typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const tripDay =
        typeof obj.tripDay === 'string' &&
        /^2027-01-(1[7-9]|2[0-9])$/.test(obj.tripDay.trim())
          ? obj.tripDay.trim()
          : '';
      if (!title || !tripDay) continue;
      cleaned.push({
        type: 'add_day_note',
        label,
        tripDay,
        title,
        timeSlot:
          typeof obj.timeSlot === 'string' && obj.timeSlot.trim()
            ? obj.timeSlot.trim().slice(0, 40)
            : undefined,
        location:
          typeof obj.location === 'string' && obj.location.trim()
            ? obj.location.trim().slice(0, 120)
            : undefined,
        notes:
          typeof obj.notes === 'string' && obj.notes.trim()
            ? obj.notes.trim().slice(0, 300)
            : undefined,
      });
    } else if (type === 'add_packing_item') {
      const title =
        typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      if (!title) continue;
      const category =
        typeof obj.category === 'string' &&
        VALID_PACKING_CATEGORIES.has(obj.category)
          ? (obj.category as Extract<
              AssistantAction,
              { type: 'add_packing_item' }
            >['category'])
          : 'Extras';
      const bag =
        typeof obj.bag === 'string' && VALID_PACKING_BAGS.has(obj.bag)
          ? (obj.bag as Extract<
              AssistantAction,
              { type: 'add_packing_item' }
            >['bag'])
          : 'carry-on';
      const rawWeight = Number(obj.weightG);
      const weightG =
        Number.isFinite(rawWeight) && rawWeight >= 0 && rawWeight <= 25000
          ? Math.round(rawWeight)
          : 100;
      cleaned.push({
        type: 'add_packing_item',
        label,
        title,
        category,
        weightG,
        bag,
        isEssential:
          typeof obj.isEssential === 'boolean' ? obj.isEssential : undefined,
        note:
          typeof obj.note === 'string' && obj.note.trim()
            ? obj.note.trim().slice(0, 160)
            : undefined,
      });
    } else if (type === 'navigate') {
      const tab =
        typeof obj.tab === 'string' && VALID_TABS.has(obj.tab)
          ? (obj.tab as Extract<AssistantAction, { type: 'navigate' }>['tab'])
          : null;
      if (!tab) continue;
      const dayId =
        typeof obj.dayId === 'string' &&
        /^2027-01-(1[7-9]|2[0-9])$/.test(obj.dayId.trim())
          ? obj.dayId.trim()
          : undefined;
      cleaned.push({ type: 'navigate', label, tab, dayId });
    } else if (type === 'speak_japanese') {
      const japanese =
        typeof obj.japanese === 'string'
          ? obj.japanese.trim().slice(0, 200)
          : '';
      const romaji =
        typeof obj.romaji === 'string' ? obj.romaji.trim().slice(0, 240) : '';
      const english =
        typeof obj.english === 'string' ? obj.english.trim().slice(0, 200) : '';
      if (!japanese) continue;
      cleaned.push({
        type: 'speak_japanese',
        label,
        japanese,
        romaji,
        english,
      });
    } else if (type === 'toggle_checklist_item') {
      const itemKey =
        typeof obj.itemKey === 'string' &&
        VALID_CHECKLIST_KEYS.has(obj.itemKey.trim())
          ? (obj.itemKey.trim() as Extract<
              AssistantAction,
              { type: 'toggle_checklist_item' }
            >['itemKey'])
          : null;
      if (!itemKey) continue;
      const isDone =
        typeof obj.isDone === 'boolean' ? obj.isDone : true;
      cleaned.push({
        type: 'toggle_checklist_item',
        label,
        itemKey,
        isDone,
      });
    } else if (type === 'update_flights') {
      const arrivalFlight =
        typeof obj.arrivalFlight === 'string' && obj.arrivalFlight.trim()
          ? obj.arrivalFlight.trim().slice(0, 40)
          : undefined;
      const arrivalTime =
        typeof obj.arrivalTime === 'string' && obj.arrivalTime.trim()
          ? obj.arrivalTime.trim().slice(0, 20)
          : undefined;
      const departureFlight =
        typeof obj.departureFlight === 'string' && obj.departureFlight.trim()
          ? obj.departureFlight.trim().slice(0, 40)
          : undefined;
      const departureTime =
        typeof obj.departureTime === 'string' && obj.departureTime.trim()
          ? obj.departureTime.trim().slice(0, 20)
          : undefined;
      if (
        !arrivalFlight &&
        !arrivalTime &&
        !departureFlight &&
        !departureTime
      ) {
        continue;
      }
      cleaned.push({
        type: 'update_flights',
        label,
        arrivalFlight,
        arrivalTime,
        departureFlight,
        departureTime,
      });
    } else if (type === 'post_group_message') {
      const body =
        typeof obj.body === 'string' ? obj.body.trim().slice(0, 1000) : '';
      if (!body) continue;
      const tag =
        typeof obj.tag === 'string' && VALID_COHORT_TAGS.has(obj.tag.trim())
          ? (obj.tag.trim() as Extract<
              AssistantAction,
              { type: 'post_group_message' }
            >['tag'])
          : 'General';
      const flightInfo =
        typeof obj.flightInfo === 'string' && obj.flightInfo.trim()
          ? obj.flightInfo.trim().slice(0, 80)
          : undefined;
      cleaned.push({
        type: 'post_group_message',
        label,
        tag,
        body,
        flightInfo,
      });
    } else if (type === 'create_group_split') {
      const title =
        typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const paidByName =
        typeof obj.paidByName === 'string'
          ? obj.paidByName.trim().slice(0, 80)
          : '';
      const amountJpy = Number(obj.amountJpy);
      const rawParticipants = Array.isArray(obj.participants)
        ? obj.participants
        : [];
      const seen = new Set<string>();
      const participants: string[] = [];
      for (const p of rawParticipants) {
        if (typeof p !== 'string') continue;
        const trimmed = p.trim().slice(0, 80);
        if (!trimmed) continue;
        const lower = trimmed.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        participants.push(trimmed);
        if (participants.length >= 20) break;
      }
      if (
        !title ||
        !paidByName ||
        !Number.isFinite(amountJpy) ||
        amountJpy <= 0 ||
        participants.length === 0
      ) {
        continue;
      }
      cleaned.push({
        type: 'create_group_split',
        label,
        title,
        paidByName,
        amountJpy: Math.round(amountJpy * 100) / 100,
        participants,
        spentDate:
          typeof obj.spentDate === 'string' && obj.spentDate.trim()
            ? obj.spentDate.trim().slice(0, 20)
            : undefined,
        notes:
          typeof obj.notes === 'string' && obj.notes.trim()
            ? obj.notes.trim().slice(0, 240)
            : undefined,
      });
    }
  }

  return cleaned;
}

function sanitizeFollowUps(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 120))
    .slice(0, 3);
}

function parseMetaJson(rawMeta: string): {
  actions: AssistantAction[];
  followUps: string[];
} {
  const withoutEnd = rawMeta.split(META_END_MARKER)[0] ?? rawMeta;
  const cleaned = withoutEnd
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) return { actions: [], followUps: [] };

  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    return {
      actions: sanitizeActions(parsed.actions),
      followUps: sanitizeFollowUps(parsed.followUps),
    };
  } catch {
    const startBrace = cleaned.indexOf('{');
    const endBrace = cleaned.lastIndexOf('}');
    if (startBrace !== -1 && endBrace > startBrace) {
      try {
        const sliced = JSON.parse(
          cleaned.slice(startBrace, endBrace + 1)
        ) as Record<string, unknown>;
        return {
          actions: sanitizeActions(sliced.actions),
          followUps: sanitizeFollowUps(sliced.followUps),
        };
      } catch {
        // Ignore malformed metadata; never break the reply
      }
    }
    return { actions: [], followUps: [] };
  }
}

function splitMarkdownAndMeta(rawText: string): {
  reply: string;
  actions: AssistantAction[];
  followUps: string[];
} {
  const markerIdx = rawText.indexOf(META_START_MARKER);
  if (markerIdx === -1) {
    return {
      reply: rawText.trim(),
      actions: [],
      followUps: [],
    };
  }
  const reply = rawText.slice(0, markerIdx).trimEnd();
  const metaPart = rawText.slice(markerIdx + META_START_MARKER.length);
  const { actions, followUps } = parseMetaJson(metaPart);
  return { reply, actions, followUps };
}

/**
 * Marker-safe streaming filter that holds back at most META_START_MARKER.length
 * characters whenever a partial `<<<KANSAI_META>>>` prefix could span chunks,
 * ensuring the delimiter never flashes in the client UI.
 */
class MetaStreamSplitter {
  private pending = '';
  private inMeta = false;
  private metaBuffer = '';

  push(chunk: string): string {
    if (!chunk) return '';
    if (this.inMeta) {
      this.metaBuffer += chunk;
      return '';
    }

    this.pending += chunk;
    const markerIdx = this.pending.indexOf(META_START_MARKER);
    if (markerIdx !== -1) {
      const safeOut = this.pending.slice(0, markerIdx);
      this.metaBuffer = this.pending.slice(
        markerIdx + META_START_MARKER.length
      );
      this.pending = '';
      this.inMeta = true;
      return safeOut;
    }

    // Hold back the shortest suffix that could be a prefix of META_START_MARKER
    let holdLen = 0;
    const maxCheck = Math.min(this.pending.length, META_START_MARKER.length - 1);
    for (let len = maxCheck; len >= 1; len -= 1) {
      if (this.pending.endsWith(META_START_MARKER.slice(0, len))) {
        holdLen = len;
        break;
      }
    }

    if (holdLen === 0) {
      const out = this.pending;
      this.pending = '';
      return out;
    }

    const safeOut = this.pending.slice(0, this.pending.length - holdLen);
    this.pending = this.pending.slice(this.pending.length - holdLen);
    return safeOut;
  }

  finish(): {
    remainingText: string;
    actions: AssistantAction[];
    followUps: string[];
  } {
    if (this.inMeta) {
      const { actions, followUps } = parseMetaJson(this.metaBuffer);
      return { remainingText: '', actions, followUps };
    }
    const remainingText = this.pending;
    this.pending = '';
    return { remainingText, actions: [], followUps: [] };
  }
}

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: string | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  const parts: string[] = [];
  for (const step of obj.steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const item of step.content ?? []) {
      if (item.type === 'text' && typeof item.text === 'string') {
        parts.push(item.text);
      }
    }
  }
  return parts.join('');
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        ...BASE_SECURITY_HEADERS,
        'Cache-Control': 'no-store, private',
      },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Use POST.' },
      405
    );
  }

  // 1. Verify authenticated Supabase user + group membership
  const authHeader = req.headers.get('Authorization')?.trim() ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Sign in with your student account to use Trip Assistant.',
      },
      401
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim() ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      {
        ok: false,
        code: 'SERVER_MISCONFIGURED',
        error: 'Supabase environment variables are unavailable in Edge Runtime.',
      },
      500
    );
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Invalid or expired session. Please sign in again.',
      },
      401
    );
  }

  const { data: isMember, error: memberError } = await supabase.rpc(
    'w27_is_group_member'
  );
  if (memberError || isMember !== true) {
    return jsonResponse(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        error:
          'Trip Assistant is restricted to verified Setsunan Winter 2027 students.',
      },
      403
    );
  }

  // 1b. Per-user sliding-window rate limit (25 req / 60s)
  const rateLimit = checkUserRateLimit(user.id);
  if (!rateLimit.allowed) {
    return jsonResponse(
      {
        ok: false,
        code: 'RATE_LIMITED',
        error: `You're sending requests too quickly. Please wait ${rateLimit.retryAfterSeconds}s and try again.`,
      },
      429,
      { 'Retry-After': String(rateLimit.retryAfterSeconds) }
    );
  }

  // 2. Guard Gemini API key (HTTP 200 JSON so client reads structured `code`)
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  if (!apiKey) {
    return jsonResponse({
      ok: false,
      code: 'MISSING_GEMINI_KEY',
      error:
        'GEMINI_API_KEY is not configured yet in Supabase Edge Function Secrets.',
    });
  }

  // 3. Parse and validate request body
  let payload: TripAssistantRequest;
  try {
    payload = (await req.json()) as TripAssistantRequest;
  } catch {
    return jsonResponse(
      { ok: false, code: 'BAD_REQUEST', error: 'Invalid JSON request body.' },
      400
    );
  }

  if (!payload || !Array.isArray(payload.messages)) {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: 'Messages array is required.',
      },
      400
    );
  }

  if (payload.messages.length > MAX_MESSAGES) {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: `Too many messages (max ${MAX_MESSAGES} turns per request).`,
      },
      400
    );
  }

  let validatedAudio: IncomingAudio | undefined;
  if (payload.audio) {
    const rawAudioBase64 =
      typeof payload.audio.base64 === 'string'
        ? payload.audio.base64.replace(/^data:[^;]+;base64,/, '').trim()
        : '';
    const rawAudioMime =
      typeof payload.audio.mimeType === 'string'
        ? payload.audio.mimeType.split(';')[0].trim().toLowerCase()
        : '';

    if (!ALLOWED_AUDIO_MIMES.has(rawAudioMime)) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error:
            'Unsupported audio format. Use WAV, WebM, MP4, OGG, or MPEG audio.',
        },
        400
      );
    }
    if (!rawAudioBase64 || rawAudioBase64.length > MAX_AUDIO_BASE64_BYTES) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Audio clip is empty or exceeds the 6MB limit.',
        },
        400
      );
    }
    validatedAudio = {
      base64: rawAudioBase64,
      mimeType: rawAudioMime as AllowedAudioMime,
    };
  }

  const voiceIntent: VoiceIntent =
    typeof payload.voiceIntent === 'string' &&
    VALID_VOICE_INTENTS.has(payload.voiceIntent)
      ? (payload.voiceIntent as VoiceIntent)
      : 'ask';

  const targetPhrase =
    typeof payload.targetPhrase === 'string' && payload.targetPhrase.trim()
      ? payload.targetPhrase.trim().slice(0, MAX_TARGET_PHRASE_CHARS)
      : undefined;

  const visionLens: VisionLens =
    typeof payload.visionLens === 'string' &&
    VALID_VISION_LENSES.has(payload.visionLens)
      ? (payload.visionLens as VisionLens)
      : 'default';

  let validatedImage: IncomingImage | undefined;
  if (payload.image) {
    const rawBase64 =
      typeof payload.image.base64 === 'string'
        ? payload.image.base64.replace(/^data:[^;]+;base64,/, '').trim()
        : '';
    const mimeType = payload.image.mimeType;

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Unsupported image format. Use JPEG, PNG, or WebP.',
        },
        400
      );
    }
    if (!rawBase64 || rawBase64.length > MAX_IMAGE_BASE64_BYTES) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Image is empty or exceeds the 4MB limit.',
        },
        400
      );
    }
    validatedImage = { base64: rawBase64, mimeType };
  }

  const hasMediaAttachment = Boolean(validatedAudio || validatedImage);

  const normalizedMessages: IncomingMessage[] = [];
  for (let idx = 0; idx < payload.messages.length; idx += 1) {
    const msg = payload.messages[idx];
    if (!msg || typeof msg !== 'object') continue;
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    const text = typeof msg.text === 'string' ? msg.text.trim() : '';
    const isLastIncoming = idx === payload.messages.length - 1;
    if (!text) {
      // Allow empty/placeholder text on the final user turn when image or audio is attached
      if (isLastIncoming && role === 'user' && hasMediaAttachment) {
        normalizedMessages.push({ role: 'user', text: '' });
      }
      continue;
    }
    if (text.length > MAX_MESSAGE_CHARS) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error: `Message exceeds ${MAX_MESSAGE_CHARS} characters.`,
        },
        400
      );
    }
    normalizedMessages.push({ role, text });
  }

  // If image, audio, or generate_reflection was requested with empty messages array or trailing assistant turn, append a user turn cleanly
  if (
    (hasMediaAttachment || voiceIntent === 'generate_reflection') &&
    (normalizedMessages.length === 0 ||
      normalizedMessages[normalizedMessages.length - 1].role !== 'user')
  ) {
    normalizedMessages.push({ role: 'user', text: '' });
  }

  if (normalizedMessages.length === 0) {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: 'Message text, photo, or audio is required.',
      },
      400
    );
  }

  if (normalizedMessages[normalizedMessages.length - 1].role !== 'user') {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: 'The latest message must be from the user.',
      },
      400
    );
  }

  const tripContext =
    typeof payload.tripContext === 'string'
      ? payload.tripContext.slice(0, MAX_CONTEXT_CHARS)
      : '';

  // 4. Build stateless Interactions API input steps (store: false for student privacy)
  const recentMessages = normalizedMessages.slice(-12);
  const lastIndex = recentMessages.length - 1;

  const inputSteps = recentMessages.map((msg, idx) => {
    const isLatestUserTurn = idx === lastIndex && msg.role === 'user';
    if (msg.role === 'assistant') {
      return {
        type: 'model_output' as const,
        content: [{ type: 'text' as const, text: msg.text }],
      };
    }

    const content: Array<
      | { type: 'text'; text: string }
      | {
          type: 'image';
          data: string;
          mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
        }
      | {
          type: 'audio';
          data: string;
          mime_type:
            | 'audio/wav'
            | 'audio/webm'
            | 'audio/ogg'
            | 'audio/mpeg'
            | 'audio/mp4'
            | 'audio/m4a';
        }
    > = [];

    const effectiveText =
      msg.text ||
      (isLatestUserTurn && validatedAudio
        ? voiceIntent === 'interpret_jp'
          ? 'Please transcribe and translate this Japanese audio, and suggest 1–2 polite Japanese replies.'
          : voiceIntent === 'pronunciation_coach'
            ? targetPhrase
              ? `Please listen to my pronunciation attempt of "${targetPhrase}" and give me a quick 2–3 line accent check.`
              : 'Please listen to my Japanese pronunciation attempt and give me a quick 2–3 line accent check.'
            : voiceIntent === 'coach_presentation'
              ? 'Please listen to my Jan 28 Japanese presentation rehearsal and grade my pronunciation, polite desu/masu phrasing, and pacing.'
              : voiceIntent === 'journal_recap'
                ? 'Please turn my spoken nightly recap into a concise daily trip journal summary (Day Highlight, Cultural Takeaway, Memorable Moment).'
                : 'Please listen to my voice question in the attached audio and answer using my Osaka trip details.'
        : isLatestUserTurn && voiceIntent === 'generate_reflection'
          ? 'Please synthesize my Osaka trip context, nightly journal entries, and Setsunan Winter Program 2027 schedule into a complete CIT-U Post-Program Reflection Report and 6-Slide Presentation Outline.'
          : isLatestUserTurn && validatedImage
            ? getVisionLensFallbackPrompt(visionLens)
            : '');

    if (effectiveText) {
      content.push({ type: 'text', text: effectiveText });
    }

    if (isLatestUserTurn && validatedImage) {
      content.push({
        type: 'image',
        data: validatedImage.base64,
        mime_type: validatedImage.mimeType,
      });
    }

    if (isLatestUserTurn && validatedAudio) {
      // Map audio/mp4 to audio/m4a if needed, preserving exact Interactions API audio MIME types
      const geminiAudioMime =
        validatedAudio.mimeType === 'audio/mp4'
          ? 'audio/m4a'
          : validatedAudio.mimeType;
      content.push({
        type: 'audio',
        data: validatedAudio.base64,
        mime_type: geminiAudioMime,
      });
    }

    return {
      type: 'user_input' as const,
      content,
    };
  });

  const mode: AssistantMode =
    payload.mode === 'detailed' ? 'detailed' : 'fast';
  const generationConfig =
    mode === 'detailed'
      ? { thinking_level: 'low' as const, max_output_tokens: 8192 }
      : { thinking_level: 'minimal' as const, max_output_tokens: 8192 };

  const systemInstruction = buildSystemInstruction(
    tripContext,
    payload.activeTab,
    mode,
    Boolean(validatedAudio),
    voiceIntent,
    visionLens,
    targetPhrase
  );
  const ai = new GoogleGenAI({ apiKey });

  // 5A. Non-streaming JSON mode (backwards-compatible when stream === false)
  if (payload.stream === false) {
    try {
      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        store: false,
        system_instruction: systemInstruction,
        input: inputSteps,
        generation_config: generationConfig,
      });

      let rawText = extractTextFromInteraction(interaction);
      if (!rawText.trim()) {
        const retry = await ai.interactions.create({
          model: MODEL_ID,
          store: false,
          system_instruction: systemInstruction,
          input: inputSteps,
          generation_config: {
            thinking_level: 'minimal',
            max_output_tokens: 4096,
          },
        });
        rawText = extractTextFromInteraction(retry);
      }

      const parsed = splitMarkdownAndMeta(rawText);
      if (!parsed.reply) {
        return jsonResponse({
          ok: false,
          code: 'ERROR',
          error:
            'Could not generate an answer for that prompt. Please rephrase and try again.',
        });
      }

      return jsonResponse({
        ok: true,
        reply: parsed.reply,
        actions: parsed.actions,
        followUps: parsed.followUps,
        model: MODEL_ID,
      });
    } catch (err) {
      console.error('[trip-assistant] Non-stream Gemini error:', safeErrorTag(err));
      return jsonResponse({
        ok: false,
        code: 'ERROR',
        error:
          'Could not reach Gemini right now. Please try again in a moment.',
      });
    }
  }

  // 5B. Live SSE Streaming mode (default when payload.stream !== false)
  const encoder = new TextEncoder();
  const formatSse = (data: Record<string, unknown>): Uint8Array =>
    encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

  const sseStream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (data: Record<string, unknown>) => {
        try {
          controller.enqueue(formatSse(data));
        } catch {
          // Client disconnected
        }
      };

      const splitter = new MetaStreamSplitter();
      let emittedChars = 0;

      try {
        const stream = await ai.interactions.create({
          model: MODEL_ID,
          store: false,
          stream: true,
          system_instruction: systemInstruction,
          input: inputSteps,
          generation_config: generationConfig,
        });

        for await (const event of stream) {
          if (
            event.event_type === 'step.delta' &&
            event.delta?.type === 'text' &&
            typeof event.delta.text === 'string' &&
            event.delta.text.length > 0
          ) {
            const safeDelta = splitter.push(event.delta.text);
            if (safeDelta) {
              emittedChars += safeDelta.length;
              sendEvent({ type: 'delta', text: safeDelta });
            }
          }
        }

        const finalized = splitter.finish();
        if (finalized.remainingText) {
          emittedChars += finalized.remainingText.length;
          sendEvent({ type: 'delta', text: finalized.remainingText });
        }

        let actions = finalized.actions;
        let followUps = finalized.followUps;

        // Zero-empty-reply guarantee: auto-retry once with fast non-streaming call
        if (emittedChars === 0) {
          const fallback = await ai.interactions.create({
            model: MODEL_ID,
            store: false,
            system_instruction: systemInstruction,
            input: inputSteps,
            generation_config: {
              thinking_level: 'minimal',
              max_output_tokens: 4096,
            },
          });
          const fallbackRaw = extractTextFromInteraction(fallback);
          const parsedFallback = splitMarkdownAndMeta(fallbackRaw);

          if (parsedFallback.reply) {
            emittedChars = parsedFallback.reply.length;
            actions = parsedFallback.actions;
            followUps = parsedFallback.followUps;
            sendEvent({ type: 'delta', text: parsedFallback.reply });
          } else {
            sendEvent({
              type: 'error',
              code: 'ERROR',
              error:
                'Could not generate a response right now. Please try asking again.',
            });
            controller.close();
            return;
          }
        }

        sendEvent({
          type: 'done',
          actions,
          followUps,
          model: MODEL_ID,
        });
      } catch (err) {
        console.error('[trip-assistant] Stream Gemini error:', safeErrorTag(err));
        sendEvent({
          type: 'error',
          code: 'ERROR',
          error:
            'Could not reach Gemini right now. Please try again in a moment.',
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(sseStream, {
    status: 200,
    headers: {
      ...BASE_SECURITY_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, private, no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    return await handleRequest(req);
  } catch (err) {
    console.error('[trip-assistant] Unhandled error:', safeErrorTag(err));
    return jsonResponse(
      {
        ok: false,
        code: 'ERROR',
        error: 'Something went wrong handling your request. Please try again.',
      },
      500
    );
  }
});
