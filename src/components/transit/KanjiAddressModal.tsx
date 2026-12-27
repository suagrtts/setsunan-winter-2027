import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Phone,
  TrainFront,
  X,
} from 'lucide-react';
import { KEY_LOCATIONS } from '../../data/tripData';

export type KanjiLocationKey = keyof typeof KEY_LOCATIONS;

const LOCATION_KEYS: KanjiLocationKey[] = [
  'dorm',
  'campus',
  'neyagawashi',
  'kix',
];

interface KanjiAddressModalProps {
  activeKey: KanjiLocationKey | null;
  onSelectKey: (key: KanjiLocationKey) => void;
  onClose: () => void;
}

export function KanjiAddressModal({
  activeKey,
  onSelectKey,
  onClose,
}: KanjiAddressModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

  const location = activeKey ? KEY_LOCATIONS[activeKey] : null;

  useEffect(() => {
    setCopied(false);
  }, [activeKey]);

  useEffect(() => {
    if (!activeKey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeKey, onClose]);

  const handleCopy = async () => {
    if (!location) return;
    const text = `${location.nameJp}\n${location.addressJp}\n${location.stationJp}${
      location.phone ? `\nTEL: ${location.phone}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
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
      {location && activeKey && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="kanji-card-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        >
          {/* Backdrop Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          {/* Full-Impact High-Contrast Card */}
          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 6 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-2xl max-h-[92dvh] overflow-y-auto surface-modal p-5 sm:p-7 space-y-5"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2
                  id="kanji-card-heading"
                  className="text-base sm:text-lg font-bold text-[var(--text-primary)]"
                >
                  Show to Station Staff or Taxi Driver
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Hold phone horizontally or turn up screen brightness for quick reading.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Japanese address card"
                className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2.2} />
              </button>
            </div>

            {/* Destination Switcher */}
            <div
              role="tablist"
              aria-label="Select destination Kanji card"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {LOCATION_KEYS.map((key) => {
                const loc = KEY_LOCATIONS[key];
                const active = key === activeKey;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectKey(key)}
                    className={`min-h-[44px] px-3 py-2 rounded-[10px] text-xs font-semibold border transition-colors text-left cursor-pointer ${
                      active
                        ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {loc.label}
                  </button>
                );
              })}
            </div>

            {/* High-Contrast Japanese Display Surface (pure white paper card for maximum scanability in Japan) */}
            <div className="rounded-[14px] border-2 border-[var(--text-primary)] bg-white text-[#14171f] p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/12 pb-3">
                <span className="font-jp text-base sm:text-lg font-bold text-[#156947]">
                  すみません、ここまでお願いします。
                </span>
                <span className="text-xs font-semibold text-[#525866]">
                  Excuse me, please take me here.
                </span>
              </div>

              <div className="space-y-3">
                <p className="font-jp text-2xl sm:text-4xl font-bold leading-snug tracking-tight text-[#0d1017]">
                  {location.nameJp}
                </p>
                <p className="font-jp text-xl sm:text-2xl font-semibold leading-relaxed text-[#1f2430]">
                  {location.addressJp}
                </p>
              </div>

              <div className="rounded-[10px] bg-[#f4f6f5] border border-black/10 p-3.5 space-y-1.5">
                <div className="flex items-start gap-2 text-[#156947] font-jp text-base sm:text-lg font-semibold">
                  <TrainFront
                    className="w-5 h-5 shrink-0 mt-0.5"
                    strokeWidth={2.2}
                  />
                  <span>{location.stationJp}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#424856] pl-7">
                  {location.stationNote}
                </p>
              </div>

              <div className="pt-2 border-t border-black/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-[#343a47]">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#525866]" />
                  <div>
                    <div className="font-semibold text-[#0d1017]">
                      {location.nameEn}
                    </div>
                    <div>{location.addressEn}</div>
                  </div>
                </div>
                {location.phone && (
                  <div className="flex items-start gap-2">
                    <Phone className="w-4 h-4 shrink-0 mt-0.5 text-[#525866]" />
                    <div>
                      <div className="font-semibold text-[#0d1017]">
                        Phone / Reception
                      </div>
                      <a
                        href={`tel:${location.phone.replace(/[^+\d]/g, '')}`}
                        className="font-mono-data font-semibold text-[#156947] underline underline-offset-2"
                      >
                        {location.phone}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {location.landmarks && (
                <p className="text-xs text-[#4a5060] bg-[#fafaf8] border border-black/8 rounded-[8px] px-3 py-2">
                  <strong className="text-[#14171f]">Landmark:</strong>{' '}
                  {location.landmarks}
                </p>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <a
                href={location.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                <ExternalLink className="w-4 h-4" strokeWidth={2} />
                Open in Google Maps
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-emerald"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.4} />
                    Copied Japanese Address
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" strokeWidth={2} />
                    Copy Japanese Address
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
