import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CarTaxiFront,
  Check,
  Clock,
  Copy,
  ExternalLink,
  LocateFixed,
  Phone,
  TrainFront,
  X,
} from 'lucide-react';
import { KEY_LOCATIONS } from '../../data/tripData';
import { useTripStore } from '../../lib/store';

const DORM_COORDS = { lat: 34.7024, lng: 135.5453 };

interface KansaiZone {
  id: string;
  label: string;
  lat: number;
  lng: number;
  cutoffLabel: string;
  /** Minutes from 00:00 JST where post-midnight times are >= 1440 (e.g. 00:05 = 1445) */
  cutoffMin: number;
  routeHome: string;
  mapsOrigin: string;
}

const KANSAI_ZONES: KansaiZone[] = [
  {
    id: 'dotonbori',
    label: 'Dotonbori / Namba',
    lat: 34.6687,
    lng: 135.5013,
    cutoffLabel: '23:35',
    cutoffMin: 23 * 60 + 35,
    routeHome: 'Osaka Metro Midosuji Line to Yodoyabashi → Keihan Local (普通) to Noe Station.',
    mapsOrigin: 'Namba+Station+Osaka',
  },
  {
    id: 'umeda',
    label: 'Umeda / Osaka Stn',
    lat: 34.7025,
    lng: 135.4959,
    cutoffLabel: '23:45',
    cutoffMin: 23 * 60 + 45,
    routeHome: 'JR Osaka Loop Line (Outer) to Kyobashi → Keihan Local (普通) 1 stop to Noe.',
    mapsOrigin: 'Osaka+Station+Umeda',
  },
  {
    id: 'kyoto',
    label: 'Kyoto / Gion',
    lat: 35.0037,
    lng: 135.772,
    cutoffLabel: '23:18',
    cutoffMin: 23 * 60 + 18,
    routeHome: 'Keihan Main Line southbound from Gion-Shijo → switch to Keihan Local (普通) to Noe.',
    mapsOrigin: 'Gion-Shijo+Station+Kyoto',
  },
  {
    id: 'fushimi',
    label: 'Fushimi Inari',
    lat: 34.9671,
    lng: 135.7727,
    cutoffLabel: '23:25',
    cutoffMin: 23 * 60 + 25,
    routeHome: 'Keihan Main Line southbound → transfer at Kyobashi or Moriguchishi to Local (普通) to Noe.',
    mapsOrigin: 'Fushimi-Inari+Station+Kyoto',
  },
  {
    id: 'usj',
    label: 'USJ',
    lat: 34.6654,
    lng: 135.4323,
    cutoffLabel: '23:25',
    cutoffMin: 23 * 60 + 25,
    routeHome: 'JR Yumesaki Line → Nishikujo → JR Osaka Loop to Kyobashi → Keihan Local (普通) to Noe.',
    mapsOrigin: 'Universal+City+Station+Osaka',
  },
  {
    id: 'nara',
    label: 'Nara',
    lat: 34.6851,
    lng: 135.843,
    cutoffLabel: '23:05',
    cutoffMin: 23 * 60 + 5,
    routeHome: 'Kintetsu-Nara Line to Tsuruhashi → JR Loop to Kyobashi → Keihan Local (普通) to Noe.',
    mapsOrigin: 'Kintetsu-Nara+Station',
  },
  {
    id: 'kobe',
    label: 'Kobe',
    lat: 34.6895,
    lng: 135.1873,
    cutoffLabel: '23:10',
    cutoffMin: 23 * 60 + 10,
    routeHome: 'JR Kobe Line to Osaka → JR Loop to Kyobashi → Keihan Local (普通) to Noe.',
    mapsOrigin: 'Motomachi+Station+Kobe',
  },
  {
    id: 'kyobashi',
    label: 'Kyobashi',
    lat: 34.6965,
    lng: 135.5342,
    cutoffLabel: '00:05',
    cutoffMin: 24 * 60 + 5,
    routeHome: 'Keihan Local (普通) northbound 1 stop to Noe — or ~18 min walk north along the tracks.',
    mapsOrigin: 'Kyobashi+Station+Osaka',
  },
  {
    id: 'setsunan',
    label: 'Setsunan Campus',
    lat: 34.7736,
    lng: 135.6164,
    cutoffLabel: '23:55',
    cutoffMin: 23 * 60 + 55,
    routeHome: 'Keihan Bus to Neyagawashi Station → Keihan Local (普通) southbound to Noe.',
    mapsOrigin: 'Setsunan+University+Neyagawa',
  },
  {
    id: 'noe',
    label: 'Noe Area',
    lat: 34.7024,
    lng: 135.5453,
    cutoffLabel: '00:10',
    cutoffMin: 24 * 60 + 10,
    routeHome: 'Walk 400m from Noe Exit 1 past Lawson along the elevated tracks to Gamou Park.',
    mapsOrigin: 'Noe+Station+Osaka',
  },
];

type TimePreviewMode = 'live' | '23:25' | '00:15';
type RescueTab = 'auto' | 'train' | 'taxi';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCurrentJstMinutes(): { hours: number; minutes: number; formatted: string } {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tokyo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const h = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '12', 10) % 24;
    const m = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
    return {
      hours: h,
      minutes: m,
      formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  } catch {
    const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
    const d = new Date(jstMs);
    const h = d.getUTCHours();
    const m = d.getUTCMinutes();
    return {
      hours: h,
      minutes: m,
      formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  }
}

function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function GetMeHomeModal() {
  const prefersReducedMotion = useReducedMotion();
  const { getMeHomeOpen, closeGetMeHome, fxRate } = useTripStore();

  const [selectedZoneId, setSelectedZoneId] = useState<string>('dotonbori');
  const [timeMode, setTimeMode] = useState<TimePreviewMode>('live');
  const [rescueTab, setRescueTab] = useState<RescueTab>('auto');
  const [liveClock, setLiveClock] = useState(() => getCurrentJstMinutes());
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'ready' | 'outside' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; distKm: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!getMeHomeOpen) return;
    setLiveClock(getCurrentJstMinutes());
    const id = window.setInterval(() => setLiveClock(getCurrentJstMinutes()), 30000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGetMeHome();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [closeGetMeHome, getMeHomeOpen]);

  const selectedZone = useMemo(
    () => KANSAI_ZONES.find((z) => z.id === selectedZoneId) ?? KANSAI_ZONES[0],
    [selectedZoneId]
  );

  const effectiveTime = useMemo(() => {
    if (timeMode === '23:25') return { hours: 23, minutes: 25, formatted: '23:25' };
    if (timeMode === '00:15') return { hours: 0, minutes: 15, formatted: '00:15' };
    return liveClock;
  }, [liveClock, timeMode]);

  // Transit day math: 00:00–04:59 counts as after midnight (1440..1739)
  const effectiveTransitMin = useMemo(() => {
    const raw = effectiveTime.hours * 60 + effectiveTime.minutes;
    return effectiveTime.hours < 5 ? raw + 24 * 60 : raw;
  }, [effectiveTime]);

  const isLateNightSurcharge = effectiveTime.hours >= 22 || effectiveTime.hours < 5;
  const minutesUntilCutoff = selectedZone.cutoffMin - effectiveTransitMin;
  const isPastLastTrain = minutesUntilCutoff <= 0;
  const isUrgentWindow = !isPastLastTrain && minutesUntilCutoff <= 45;

  const activeDisplayMode: 'train' | 'taxi' =
    rescueTab === 'auto' ? (isPastLastTrain ? 'taxi' : 'train') : rescueTab;

  // Distance to Noe Dorm: live GPS if inside Kansai (<120 km), else selected zone Haversine
  const distanceKm = useMemo(() => {
    if (gpsCoords && gpsCoords.distKm < 120) {
      return Math.max(0.4, gpsCoords.distKm);
    }
    const zoneDist = haversineKm(
      selectedZone.lat,
      selectedZone.lng,
      DORM_COORDS.lat,
      DORM_COORDS.lng
    );
    return Math.max(0.4, zoneDist);
  }, [gpsCoords, selectedZone]);

  // Osaka Taxi Fare estimate: ¥600 base + ¥320/km * 1.22 road factor + 20% surcharge (22:00–05:00 JST)
  const taxiEstimate = useMemo(() => {
    const roadKm = Math.max(1.0, distanceKm * 1.22);
    const rawJpy = 600 + roadKm * 320;
    const withNight = isLateNightSurcharge ? rawJpy * 1.2 : rawJpy;
    const roundedJpy = Math.max(600, Math.round(withNight / 100) * 100);
    const lowJpy = Math.max(600, Math.round((roundedJpy * 0.9) / 100) * 100);
    const highJpy = Math.round((roundedJpy * 1.15) / 100) * 100;
    return {
      jpy: roundedJpy,
      lowJpy,
      highJpy,
      php: Math.round(roundedJpy * fxRate),
      roadKm: roadKm.toFixed(1),
    };
  }, [distanceKm, fxRate, isLateNightSurcharge]);

  const mapsHomeUrl = useMemo(() => {
    const dest = encodeURIComponent(KEY_LOCATIONS.dorm.addressEn);
    if (gpsCoords && gpsCoords.distKm < 120) {
      return `https://www.google.com/maps/dir/?api=1&origin=${gpsCoords.lat.toFixed(5)},${gpsCoords.lng.toFixed(5)}&destination=${dest}&travelmode=transit`;
    }
    return `https://www.google.com/maps/dir/?api=1&origin=${selectedZone.mapsOrigin}&destination=${dest}&travelmode=transit`;
  }, [gpsCoords, selectedZone.mapsOrigin]);

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('GPS is not supported in this browser. Pick your area below instead.');
      return;
    }

    setGpsStatus('locating');
    setGpsMessage('Checking your GPS location…');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const distToDorm = haversineKm(lat, lng, DORM_COORDS.lat, DORM_COORDS.lng);
        setGpsCoords({ lat, lng, distKm: distToDorm });

        if (distToDorm > 120) {
          setGpsStatus('outside');
          setGpsMessage(
            `You're about ${Math.round(distToDorm).toLocaleString()} km from Osaka right now. Pick any Kansai spot below to test routes.`
          );
          return;
        }

        // Auto-match closest Kansai zone
        let nearest = KANSAI_ZONES[0];
        let bestDist = Infinity;
        for (const z of KANSAI_ZONES) {
          const d = haversineKm(lat, lng, z.lat, z.lng);
          if (d < bestDist) {
            bestDist = d;
            nearest = z;
          }
        }
        setSelectedZoneId(nearest.id);
        setGpsStatus('ready');
        setGpsMessage(
          `Near ${nearest.label} · ${distToDorm.toFixed(1)} km from Noe Dorm`
        );
      },
      (err) => {
        setGpsStatus('error');
        if (err.code === err.PERMISSION_DENIED) {
          setGpsMessage('Location access was blocked. Tap your current area below instead.');
        } else {
          setGpsMessage('Could not get a GPS fix right now. Tap your current area below.');
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleCopyDormAddress = async () => {
    const text = `〒536-0005 大阪府大阪市城東区中央2-2-26\n学校法人常翔学園 国際学生宿舎 (京阪 野江駅 近く)\nTEL: 06-6935-8990`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <AnimatePresence>
      {getMeHomeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="get-me-home-heading"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={closeGetMeHome}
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
            className="relative z-10 w-full max-w-2xl max-h-[92dvh] overflow-y-auto surface-modal p-5 sm:p-7 space-y-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <h2
                  id="get-me-home-heading"
                  className="text-lg sm:text-xl font-semibold text-[var(--text-primary)]"
                >
                  Get Me Back to Noe Dorm
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Live last-train countdown (Keihan Local only) and instant Osaka taxi fallback.
                </p>
              </div>
              <button
                type="button"
                onClick={closeGetMeHome}
                aria-label="Close Get Me Home"
                className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            {/* Clock + Time Preview Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Clock className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.9} />
                <span>Osaka time:</span>
                <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                  {effectiveTime.formatted} JST
                </span>
                {timeMode !== 'live' && (
                  <span className="chip-neutral">Preview</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'live' as const, label: 'Live JST' },
                    { id: '23:25' as const, label: 'Preview 23:25' },
                    { id: '00:15' as const, label: 'Preview 00:15 (Past Last Train)' },
                  ] as const
                ).map((item) => {
                  const active = timeMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setTimeMode(item.id);
                        setRescueTab('auto');
                      }}
                      className={`min-h-[44px] px-3 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location Picker: GPS Button + Instant Manual Zone Chips */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Where are you right now?
                </span>
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={gpsStatus === 'locating'}
                  className="btn-secondary"
                >
                  <LocateFixed className="w-4 h-4" strokeWidth={1.9} />
                  <span>{gpsStatus === 'locating' ? 'Locating…' : 'Use My GPS'}</span>
                </button>
              </div>

              {gpsMessage && (
                <p className="text-xs text-[var(--text-secondary)] surface-subtle px-3.5 py-2.5">
                  {gpsMessage}
                </p>
              )}

              <div
                role="tablist"
                aria-label="Choose your current Kansai area"
                className="flex flex-wrap gap-1.5"
              >
                {KANSAI_ZONES.map((zone) => {
                  const active = zone.id === selectedZone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedZoneId(zone.id)}
                      className={`min-h-[44px] px-3 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {zone.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode Switcher: Train Watch vs Taxi Rescue */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Route or Taxi Rescue mode"
                className="inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDisplayMode === 'train'}
                  onClick={() => setRescueTab('train')}
                  className={`min-h-[44px] px-3.5 rounded-[8px] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeDisplayMode === 'train'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <TrainFront className="w-3.5 h-3.5" strokeWidth={1.9} />
                  Last Train Watch
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDisplayMode === 'taxi'}
                  onClick={() => setRescueTab('taxi')}
                  className={`min-h-[44px] px-3.5 rounded-[8px] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeDisplayMode === 'taxi'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <CarTaxiFront className="w-3.5 h-3.5" strokeWidth={1.9} />
                  Taxi Rescue
                </button>
              </div>

              <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                ~{distanceKm.toFixed(1)} km to Noe Dorm
              </span>
            </div>

            {/* Train Watch Card OR Automatic Taxi Rescue Card */}
            {activeDisplayMode === 'train' ? (
              <div className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Last train from {selectedZone.label} to Noe Station
                    </p>
                    <div className="flex items-baseline gap-2.5 mt-1">
                      <span className="font-mono-data text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                        {selectedZone.cutoffLabel}
                      </span>
                      <span
                        className={`font-mono-data text-sm font-semibold tabular-nums ${
                          isPastLastTrain || isUrgentWindow
                            ? 'text-[var(--accent-urgent)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {isPastLastTrain
                          ? 'Past last train'
                          : `${formatDurationMinutes(minutesUntilCutoff)} left`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="surface-subtle p-4 space-y-1.5 text-sm">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    Route back to Noe Dorm
                  </div>
                  <p className="text-[var(--text-primary)] leading-relaxed">
                    {selectedZone.routeHome}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] pt-1">
                    Reminder: Noe Station is Keihan Local (普通) only — Express and Sub-Express trains skip Noe.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setRescueTab('taxi')}
                    className="btn-secondary"
                  >
                    <CarTaxiFront className="w-4 h-4" strokeWidth={1.9} />
                    Switch to Taxi Card
                  </button>
                  <a
                    href={mapsHomeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary"
                  >
                    <span>Open Google Maps Home</span>
                    <ExternalLink className="w-4 h-4" strokeWidth={1.9} />
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Status Banner */}
                <div className="surface-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[var(--accent-urgent)]">
                      {isPastLastTrain
                        ? `Past ${selectedZone.cutoffLabel} last train from ${selectedZone.label}`
                        : `Taxi Rescue from ${selectedZone.label}`}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Estimated Osaka taxi ({taxiEstimate.roadKm} km road
                      {isLateNightSurcharge ? ' · includes 20% 22:00–05:00 night rate' : ''})
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-mono-data text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                      ~¥{taxiEstimate.lowJpy.toLocaleString()}–¥{taxiEstimate.highJpy.toLocaleString()}
                    </div>
                    <div className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                      ≈ ₱{taxiEstimate.php.toLocaleString()} est.
                    </div>
                  </div>
                </div>

                {/* Bright-Screen Pure White Taxi Card */}
                <div className="rounded-[14px] border border-black/15 bg-white text-[#141413] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black/10 pb-3">
                    <span className="font-jp text-lg sm:text-xl font-bold text-[#141413]">
                      ここまでお願いします
                    </span>
                    <span className="text-xs text-[#575752]">
                      Koko made onegaishimasu · Please take me here
                    </span>
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono-data text-base sm:text-lg font-semibold text-[#575752]">
                      〒536-0005
                    </p>
                    <p className="font-jp text-2xl sm:text-3xl font-bold leading-snug text-[#141413]">
                      大阪府大阪市城東区中央2-2-26
                    </p>
                    <p className="font-jp text-xl sm:text-2xl font-semibold text-[#2a2a28]">
                      学校法人常翔学園 国際学生宿舎
                    </p>
                    <p className="font-jp text-sm sm:text-base font-medium text-[#575752]">
                      （京阪 野江駅 近く · 蒲生公園の隣）
                    </p>
                  </div>

                  <div className="pt-3 border-t border-black/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#575752]">
                    <span>2-2-26 Chuo, Joto-ku, Osaka 536-0005</span>
                    <a
                      href="tel:+81669358990"
                      className="min-h-[44px] inline-flex items-center gap-1.5 font-mono-data font-semibold text-[#141413] underline underline-offset-2"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      06-6935-8990
                    </a>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <a
                    href={mapsHomeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                  >
                    <ExternalLink className="w-4 h-4" strokeWidth={1.9} />
                    Open Google Maps Home
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyDormAddress()}
                    className="btn-primary"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={2.2} />
                        Copied Dorm Address
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" strokeWidth={1.9} />
                        Copy Japanese Address
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
