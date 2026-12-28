import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { KEY_LOCATIONS, PROGRAM_INFO } from '../data/tripData';
import { useTripStore } from '../lib/store';

function CheatSheetContent() {
  const { profile } = useTripStore();

  return (
    <div className="bg-white text-[#111111] p-6 sm:p-8 space-y-5 text-xs leading-relaxed">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-3">
        <div>
          <div className="text-lg font-bold tracking-tight">
            Osaka Winter Trip 2027 — Offline Pocket Sheet
          </div>
          <div className="text-[11px] text-[#444444]">
            {PROGRAM_INFO.programName} · {PROGRAM_INFO.datesLabel} · {profile.displayName} (
            {profile.university})
          </div>
        </div>
        <div className="text-right font-mono-data text-[11px]">
          <div>Emergency: 110 / 119</div>
          <div>24/7 English: 050-3816-2787</div>
        </div>
      </div>

      {/* Dorm & Campus Addresses (Kanji + English) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            Dormitory (Show to Driver / Staff)
          </div>
          <div className="font-jp text-sm font-bold">{KEY_LOCATIONS.dorm.nameJp}</div>
          <div className="font-jp text-xs font-medium">{KEY_LOCATIONS.dorm.addressJp}</div>
          <div className="pt-1 text-[11px] text-[#333333]">
            {KEY_LOCATIONS.dorm.nameEn}
            <br />
            {KEY_LOCATIONS.dorm.addressEn}
          </div>
          <div className="font-mono-data text-[11px] font-semibold pt-1">
            Tel: {KEY_LOCATIONS.dorm.phone} · Noe Station Exit 1 (400m)
          </div>
        </div>

        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            Host University Campus
          </div>
          <div className="font-jp text-sm font-bold">{KEY_LOCATIONS.campus.nameJp}</div>
          <div className="font-jp text-xs font-medium">{KEY_LOCATIONS.campus.addressJp}</div>
          <div className="pt-1 text-[11px] text-[#333333]">
            {KEY_LOCATIONS.campus.nameEn}
            <br />
            {KEY_LOCATIONS.campus.addressEn}
          </div>
          <div className="font-mono-data text-[11px] font-semibold pt-1">
            Tel: {KEY_LOCATIONS.campus.phone} · {KEY_LOCATIONS.campus.email}
          </div>
        </div>
      </div>

      {/* Airport & Daily Commute */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            Airport to Dorm (KIX → Noe)
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[#222222]">
            <li>Get ICOCA (Android/card) or activate Welcome Suica Mobile (iPhone) at KIX.</li>
            <li>
              <strong>JR Kansai Airport Rapid (Cars 1–4 ONLY!)</strong> → Tennoji (~50 min).
            </li>
            <li>
              <strong>JR Osaka Loop Line</strong> via Tsuruhashi → Kyobashi (~15 min, ~¥1,220
              total JR).
            </li>
            <li>
              <strong>Keihan Main Line LOCAL (普通) ONLY</strong> → Noe Station (1 stop, ¥180).
            </li>
            <li>Exit 1 by Lawson → turn right along tracks 400m to brown brick/green roof dorm.</li>
          </ol>
        </div>

        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            Daily School Commute (Dorm → Setsunan)
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[#222222]">
            <li>
              Leave dorm by <strong>08:10</strong> for 09:20 classes (~¥1,020–¥1,100 roundtrip).
            </li>
            <li>
              <strong>Keihan Noe</strong> northbound → <strong>Neyagawashi Station</strong> (~20
              min, ¥280).
            </li>
            <li>
              Exit via <strong>West Exit (西口)</strong> → <strong>Bus Stop #3</strong>.
            </li>
            <li>
              Take <strong>Keihan Bus Routes 3, 5, 10, 11, 12</strong> or Direct University Bus (~15
              min, ~¥250).
            </li>
            <li>
              Get off at <strong>Setsunan University (摂南大学)</strong>. Tap ICOCA at front exit.
            </li>
          </ol>
        </div>
      </div>

      {/* Saved Flight Details & Quick Numbers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            My Saved Flights
          </div>
          <div className="text-[11px] space-y-0.5">
            <div>
              <strong>Arrival (Jan 17):</strong>{' '}
              <span className="font-mono-data">
                {profile.arrivalFlight || 'Not entered'} · {profile.arrivalTime || '15:30'} JST
              </span>
            </div>
            <div>
              <strong>Departure (Jan 29):</strong>{' '}
              <span className="font-mono-data">
                {profile.departureFlight || 'Not entered'} · {profile.departureTime || '16:45'} JST
              </span>
            </div>
            <div className="text-[#555555] pt-0.5">
              Leave dorm 4 hours before takeoff on Jan 29.
            </div>
          </div>
        </div>

        <div className="border border-[#cccccc] rounded-[8px] p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#555555]">
            Emergency & Essential Reminders
          </div>
          <div className="text-[11px] space-y-0.5">
            <div>
              <strong>Police:</strong> <span className="font-mono-data">110</span> ·{' '}
              <strong>Fire/Ambulance:</strong> <span className="font-mono-data">119</span>
            </div>
            <div>
              <strong>Japan Visitor Hotline (24/7 EN):</strong>{' '}
              <span className="font-mono-data">050-3816-2787</span>
            </div>
            <div>
              <strong>LINE Contact:</strong> Naoki Ito (Setsunan Global Center)
            </div>
            <div className="text-[#555555]">
              Osaka escalators: Stand RIGHT · Physical passport needed for ≥ ¥5,500 Tax-Free.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrintCheatSheet() {
  const { printSheetOpen, closePrintSheet } = useTripStore();

  useEffect(() => {
    if (!printSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePrintSheet();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closePrintSheet, printSheetOpen]);

  return (
    <>
      {/* Dedicated Print-Only Output (renders cleanly when browser prints) */}
      <div className="print-only-sheet">
        <CheatSheetContent />
      </div>

      {/* Screen Preview Modal */}
      {printSheetOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-sheet-title"
        >
          <div
            onClick={closePrintSheet}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <div className="relative z-10 w-full max-w-3xl surface-modal flex flex-col max-h-[90dvh] overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="print-sheet-title"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  Offline Pocket Cheat Sheet (1-Page PDF)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Save as PDF or print a paper copy for your carry-on backpack before flying.
                </p>
              </div>
              <button
                type="button"
                onClick={closePrintSheet}
                aria-label="Close cheat sheet preview"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--bg-subtle)]">
              <div className="rounded-[10px] overflow-hidden border border-[var(--border-default)]">
                <CheatSheetContent />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={closePrintSheet} className="btn-secondary">
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary"
              >
                <Printer className="w-4 h-4" />
                Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
