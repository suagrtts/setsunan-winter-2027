export interface DailyWeatherPoint {
  dateIso: string;
  weekday: string;
  minC: number;
  maxC: number;
  weatherCode: number;
  condition: string;
  precipChance: number;
}

export interface LiveWeatherData {
  tempC: number;
  feelsLikeC: number;
  windKmh: number;
  weatherCode: number;
  condition: string;
  layeringTip: string;
  daily: DailyWeatherPoint[];
  fetchedAt: string;
}

export interface LiveFxData {
  rate: number;
  fetchedAt: string;
}

const WEATHER_CACHE_KEY = 'kansai27_live_weather_v1';
const FX_CACHE_KEY = 'kansai27_live_fx_v1';

const WEATHER_TTL_MS = 30 * 60 * 1000; // 30 minutes
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mild';
}

export function buildLayeringTip(tempC: number, windKmh: number, code: number): string {
  const wet =
    (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  const snowy = (code >= 71 && code <= 77) || code === 85 || code === 86;

  if (snowy) return 'Cold snow · Wear thermal layers, waterproof coat, and gloves';
  if (wet) return 'Wet weather · Bring a folding umbrella and water-resistant jacket';
  if (tempC <= 5 || windKmh >= 22) {
    return 'Chilly wind · Wear thermal base, warm coat, scarf, and gloves';
  }
  if (tempC <= 11) {
    return 'Crisp winter air · Layer a sweater under a windproof coat';
  }
  if (tempC <= 17) {
    return 'Cool outside · Light jacket or hoodie is enough for walking';
  }
  return 'Mild weather · Comfortable layers for walking and warm trains';
}

function formatShortWeekday(dateIso: string): string {
  try {
    const d = new Date(`${dateIso}T12:00:00+09:00`);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      timeZone: 'Asia/Tokyo',
    }).format(d);
  } catch {
    return dateIso.slice(5);
  }
}

export function readCachedWeather(): LiveWeatherData | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveWeatherData;
    if (typeof parsed?.tempC !== 'number' || !parsed.fetchedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readCachedFx(): LiveFxData | null {
  try {
    const raw = window.localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveFxData;
    if (
      typeof parsed?.rate !== 'number' ||
      parsed.rate < 0.2 ||
      parsed.rate > 0.8 ||
      !parsed.fetchedAt
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchOsakaWeather(force = false): Promise<LiveWeatherData | null> {
  const cached = readCachedWeather();
  if (!force && cached) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (Number.isFinite(age) && age < WEATHER_TTL_MS) {
      return cached;
    }
  }

  try {
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=34.6937&longitude=135.5023&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=Asia%2FTokyo&forecast_days=5';
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return cached;

    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        weather_code?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const tempC = Math.round(Number(json.current?.temperature_2m ?? NaN));
    if (!Number.isFinite(tempC)) return cached;

    const feelsLikeC = Math.round(Number(json.current?.apparent_temperature ?? tempC));
    const windKmh = Math.round(Number(json.current?.wind_speed_10m ?? 0));
    const weatherCode = Number(json.current?.weather_code ?? 0);
    const condition = describeWmoCode(weatherCode);

    const times = json.daily?.time ?? [];
    const daily: DailyWeatherPoint[] = times.slice(0, 5).map((dateIso, i) => {
      const code = Number(json.daily?.weather_code?.[i] ?? weatherCode);
      return {
        dateIso,
        weekday: formatShortWeekday(dateIso),
        minC: Math.round(Number(json.daily?.temperature_2m_min?.[i] ?? tempC - 3)),
        maxC: Math.round(Number(json.daily?.temperature_2m_max?.[i] ?? tempC + 2)),
        weatherCode: code,
        condition: describeWmoCode(code),
        precipChance: Math.round(Number(json.daily?.precipitation_probability_max?.[i] ?? 0)),
      };
    });

    const data: LiveWeatherData = {
      tempC,
      feelsLikeC,
      windKmh,
      weatherCode,
      condition,
      layeringTip: buildLayeringTip(tempC, windKmh, weatherCode),
      daily,
      fetchedAt: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota issues
    }
    return data;
  } catch {
    return cached;
  }
}

export async function fetchLiveJpyToPhp(force = false): Promise<LiveFxData | null> {
  const cached = readCachedFx();
  if (!force && cached) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (Number.isFinite(age) && age < FX_TTL_MS) {
      return cached;
    }
  }

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/JPY', {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return cached;
    const json = (await res.json()) as { rates?: { PHP?: number } };
    const rawRate = Number(json.rates?.PHP ?? NaN);
    if (!Number.isFinite(rawRate) || rawRate < 0.2 || rawRate > 0.8) {
      return cached;
    }

    const data: LiveFxData = {
      rate: Number(rawRate.toFixed(4)),
      fetchedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
    return data;
  } catch {
    return cached;
  }
}
