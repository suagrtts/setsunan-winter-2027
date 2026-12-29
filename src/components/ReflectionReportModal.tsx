import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Mic,
  Printer,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ITINERARY_DAYS } from '../data/tripData';
import {
  AudioRecorderController,
  formatRecordingDuration,
  type RecordedWavResult,
} from '../lib/audioRecorder';
import { useTripStore } from '../lib/store';
import { buildTripAiContext } from '../lib/tripAiContext';
import { streamTripAssistant } from '../lib/tripAssistantApi';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../lib/userStorage';
import { MessageContent } from './assistant/MessageContent';

type ModalTab = 'recaps' | 'report';

function countVisitedSpots(userId: string | null): number {
  const parsed = readUserJson<unknown>(userId, 'visited_spots', {});
  if (Array.isArray(parsed)) return parsed.length;
  if (parsed && typeof parsed === 'object') {
    return Object.values(parsed as Record<string, unknown>).filter(Boolean).length;
  }
  return 0;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function printMarkdownInCleanFrame(markdown: string, studentName: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const htmlBody = lines
    .map((rawLine) => {
      const line = rawLine.trim();
      if (!line) return '<div style="height:8px"></div>';
      const escaped = escapeHtml(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      if (line.startsWith('### ')) return `<h3>${escaped.slice(4)}</h3>`;
      if (line.startsWith('## ')) return `<h2>${escaped.slice(3)}</h2>`;
      if (line.startsWith('# ')) return `<h1>${escaped.slice(2)}</h1>`;
      if (/^[-*•]\s+/.test(line)) return `<p style="margin:3px 0 3px 16px">• ${escaped.replace(/^[-*•]\s+/, '')}</p>`;
      return `<p>${escaped}</p>`;
    })
    .join('');

  const doc = iframe.contentDocument;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CIT-U Winter Program 2027 Reflection Report</title>
  <style>
    @page { size: A4 portrait; margin: 16mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #141413; font-size: 11pt; line-height: 1.55; margin: 0; }
    h1 { font-size: 17pt; margin: 0 0 8px; border-bottom: 1.5px solid #141413; padding-bottom: 6px; }
    h2 { font-size: 13pt; margin: 16px 0 6px; }
    h3 { font-size: 11.5pt; margin: 12px 0 4px; }
    p { margin: 4px 0; }
    .meta { font-size: 9.5pt; color: #555; margin-bottom: 14px; }
  </style>
</head>
<body>
  <div class="meta">Setsunan University Winter Program 2027 (Jan 17–29, 2027) · ${escapeHtml(studentName)}</div>
  ${htmlBody}
</body>
</html>`);
  doc.close();

  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  }, 120);
}

export function ReflectionReportModal() {
  const {
    user,
    reportModalOpen,
    closeReportModal,
    journalEntries,
    saveJournalEntry,
    deleteJournalEntry,
    profile,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    pollVotes,
    liveWeather,
    simulatedOsakaDay,
    groupSplits,
    groupCheckins,
  } = useTripStore();

  const userId = user?.id ?? null;
  const shouldReduceMotion = useReducedMotion();

  const [tab, setTab] = useState<ModalTab>('recaps');
  const [selectedDayIso, setSelectedDayIso] = useState<string>(
    simulatedOsakaDay ?? ITINERARY_DAYS[4].dateIso
  );
  const [draftText, setDraftText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  // Voice recording state for 30s Night Recap
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(20).fill(0.1));
  const [recSec, setRecSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSummarizingVoice, setIsSummarizingVoice] = useState(false);
  const voiceAbortRef = useRef<AbortController | null>(null);

  // CIT-U Reflection Report state (strictly user-scoped)
  const [reportMarkdown, setReportMarkdown] = useState<string>(() => {
    const saved = readUserJson<unknown>(userId, 'reflection_report', '');
    return typeof saved === 'string' ? saved : '';
  });
  const [visitedCount, setVisitedCount] = useState<number>(() =>
    countVisitedSpots(userId)
  );
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const reportAbortRef = useRef<AbortController | null>(null);

  const selectedDay = useMemo(
    () => ITINERARY_DAYS.find((d) => d.dateIso === selectedDayIso) ?? ITINERARY_DAYS[0],
    [selectedDayIso]
  );

  const existingEntry = useMemo(
    () => journalEntries.find((e) => e.dateIso === selectedDayIso) ?? null,
    [journalEntries, selectedDayIso]
  );

  // Sync draft textarea when selected day or saved entry changes
  useEffect(() => {
    setDraftText(existingEntry?.text ?? '');
    setSavedNotice(false);
    setVoiceError(null);
  }, [existingEntry?.text, selectedDayIso]);

  // Load saved report & visited spots strictly per user, and re-hydrate on cloud vault sync
  useEffect(() => {
    setReportError(null);
    if (!userId) {
      setReportMarkdown('');
      setVisitedCount(0);
      return;
    }
    const saved = readUserJson<unknown>(userId, 'reflection_report', '');
    setReportMarkdown(typeof saved === 'string' ? saved : '');
    setVisitedCount(countVisitedSpots(userId));
  }, [userId]);

  useEffect(() => {
    if (reportModalOpen) {
      setVisitedCount(countVisitedSpots(userId));
    }
  }, [reportModalOpen, userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setReportMarkdown('');
        setVisitedCount(0);
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      const saved = readUserJson<unknown>(userId, 'reflection_report', '');
      setReportMarkdown(typeof saved === 'string' ? saved : '');
      setVisitedCount(countVisitedSpots(userId));
    });
  }, [userId]);

  // Esc key & cleanup on close
  useEffect(() => {
    if (!reportModalOpen) {
      recorderRef.current?.cancel();
      voiceAbortRef.current?.abort();
      reportAbortRef.current?.abort();
      setIsRecording(false);
      setIsSummarizingVoice(false);
      setIsGeneratingReport(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeReportModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeReportModal, reportModalOpen]);

  const buildSnapshotContext = useCallback(() => {
    return buildTripAiContext({
      userId,
      activeTab: 'overview',
      activeDayId: selectedDayIso,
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
  }, [
    checklist,
    dayNotes,
    expenses,
    fxRate,
    groupCheckins,
    groupSplits,
    includeUsj,
    journalEntries,
    liveWeather,
    packingItems,
    pollVotes,
    profile,
    selectedDayIso,
    simulatedOsakaDay,
    userId,
  ]);

  const submitVoiceRecap = useCallback(
    async (audio: RecordedWavResult) => {
      setIsSummarizingVoice(true);
      setVoiceError(null);
      voiceAbortRef.current?.abort();
      const controller = new AbortController();
      voiceAbortRef.current = controller;

      let streamed = '';
      try {
        const res = await streamTripAssistant({
          messages: [
            {
              role: 'user',
              text: `Turn my voice recap for Day ${selectedDay.dayNumber} (${selectedDay.weekday}, ${selectedDay.shortDate} — ${selectedDay.title}) into a clean nightly trip journal entry.`,
            },
          ],
          tripContext: buildSnapshotContext(),
          audio: { base64: audio.base64, mimeType: audio.mimeType },
          voiceIntent: 'journal_recap',
          activeTab: 'overview',
          mode: 'fast',
          signal: controller.signal,
          onDelta: (chunk) => {
            streamed += chunk;
            setDraftText(streamed);
          },
        });

        if (!res.ok) {
          setVoiceError(res.error ?? 'Could not turn voice recording into a recap right now.');
          return;
        }
        const finalText = (res.reply || streamed).trim();
        if (finalText) {
          setDraftText(finalText);
          saveJournalEntry({
            dateIso: selectedDay.dateIso,
            dayNumber: selectedDay.dayNumber,
            text: finalText,
            viaVoice: true,
          });
          setSavedNotice(true);
          window.setTimeout(() => setSavedNotice(false), 2200);
        }
      } finally {
        setIsSummarizingVoice(false);
      }
    },
    [buildSnapshotContext, saveJournalEntry, selectedDay]
  );

  const handleStartRecording = async () => {
    setVoiceError(null);
    const controller = new AudioRecorderController();
    recorderRef.current = controller;
    setRecSec(0);
    setLevels(Array(20).fill(0.12));

    try {
      await controller.start({
        onLevels: (bars) => setLevels(bars),
        onDuration: (secs) => setRecSec(secs),
        onAutoStop: (result) => {
          setIsRecording(false);
          void submitVoiceRecap(result);
        },
        onError: (msg) => {
          setIsRecording(false);
          setVoiceError(msg);
        },
      });
      setIsRecording(true);
    } catch (err) {
      setIsRecording(false);
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'Microphone unavailable. You can still type your nightly recap below.'
      );
    }
  };

  const handleStopAndSummarize = () => {
    const result = recorderRef.current?.stop() ?? null;
    setIsRecording(false);
    if (!result) {
      setVoiceError('No audio was captured. Try recording again or type your recap below.');
      return;
    }
    void submitVoiceRecap(result);
  };

  const handleCancelRecording = () => {
    recorderRef.current?.cancel();
    setIsRecording(false);
    setRecSec(0);
  };

  const handleManualSave = () => {
    const clean = draftText.trim();
    if (!clean) return;
    saveJournalEntry({
      dateIso: selectedDay.dateIso,
      dayNumber: selectedDay.dayNumber,
      text: clean,
      viaVoice: existingEntry?.viaVoice ?? false,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleGenerateReport = async () => {
    if (isGeneratingReport) {
      reportAbortRef.current?.abort();
      setIsGeneratingReport(false);
      return;
    }

    setReportError(null);
    setIsGeneratingReport(true);
    setReportMarkdown('');
    const controller = new AbortController();
    reportAbortRef.current = controller;

    let streamed = '';
    try {
      const res = await streamTripAssistant({
        messages: [
          {
            role: 'user',
            text: 'Generate my complete CIT-U Post-Program Reflection Report and 6-Slide Presentation Outline for the Setsunan University Winter Program 2027, grounded in my actual recaps, visited spots, classes, and Osaka trip schedule.',
          },
        ],
        tripContext: buildSnapshotContext(),
        voiceIntent: 'generate_reflection',
        activeTab: 'overview',
        mode: 'detailed',
        signal: controller.signal,
        onDelta: (chunk) => {
          streamed += chunk;
          setReportMarkdown(streamed);
        },
      });

      if (!res.ok) {
        setReportError(res.error ?? 'Could not generate the report right now.');
        return;
      }

      const finalReport = (res.reply || streamed).trim();
      if (finalReport) {
        setReportMarkdown(finalReport);
        writeUserJson(userId, 'reflection_report', finalReport);
      }
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!reportMarkdown.trim()) return;
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadMd = () => {
    if (!reportMarkdown.trim()) return;
    const blob = new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CITU-Winter-Program-2027-Reflection.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const savedDateSet = useMemo(
    () => new Set(journalEntries.map((e) => e.dateIso)),
    [journalEntries]
  );

  return (
    <AnimatePresence>
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reflection-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeReportModal}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-3xl max-h-[92dvh] surface-modal flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="reflection-modal-title"
                  className="text-base sm:text-lg font-semibold text-[var(--text-primary)]"
                >
                  Nightly Voice Journal & CIT-U Report
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Record quick 30-second nightly recaps in Osaka, then generate your CIT-U
                  post-program reflection report and slide outline.
                </p>
              </div>
              <button
                type="button"
                onClick={closeReportModal}
                aria-label="Close Nightly Voice Journal"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Clean 2-Tab Switcher */}
            <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-[var(--border-subtle)]">
              <div
                role="tablist"
                aria-label="Journal and Report tabs"
                className="inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-subtle)] w-full sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'recaps'}
                  onClick={() => setTab('recaps')}
                  className={`flex-1 sm:flex-initial min-h-[44px] px-2.5 sm:px-4 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                    tab === 'recaps'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    <span className="hidden sm:inline">Nightly </span>Recaps ({journalEntries.length}/13)
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'report'}
                  onClick={() => setTab('report')}
                  className={`flex-1 sm:flex-initial min-h-[44px] px-2.5 sm:px-4 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                    tab === 'report'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    CIT-U Report<span className="hidden sm:inline"> & Slides</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
              {tab === 'recaps' ? (
                <>
                  {/* Day Pill Rail */}
                  <div
                    role="tablist"
                    aria-label="Choose trip day"
                    className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1"
                  >
                    {ITINERARY_DAYS.map((day) => {
                      const active = day.dateIso === selectedDayIso;
                      const hasRecap = savedDateSet.has(day.dateIso);
                      return (
                        <button
                          key={day.dateIso}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedDayIso(day.dateIso)}
                          className={`min-h-[44px] px-3 rounded-[8px] text-xs font-mono-data shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] font-semibold'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span>
                            D{day.dayNumber} {day.shortDate.replace('Jan ', '1/')}
                          </span>
                          {hasRecap && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                active
                                  ? 'bg-[var(--ink-solid-fg)]'
                                  : 'bg-[var(--accent-done)]'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Day Context */}
                  <div className="surface-subtle p-4 space-y-1">
                    <div className="font-mono-data text-[11px] text-[var(--text-muted)]">
                      Day {selectedDay.dayNumber} · {selectedDay.weekday}, {selectedDay.shortDate}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {selectedDay.title}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {selectedDay.freeTimePlan.area} — {selectedDay.freeTimePlan.headline}
                    </p>
                  </div>

                  {/* 30-Second Voice Recorder Strip */}
                  <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3">
                    {isRecording ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[var(--text-primary)]">
                            Recording nightly recap (English, Taglish, Bisaya, or JP)…
                          </span>
                          <span className="font-mono-data text-[var(--text-secondary)]">
                            {formatRecordingDuration(recSec)} / 0:45
                          </span>
                        </div>
                        <div
                          className="h-10 flex items-center justify-center gap-1 px-2 rounded-[8px] bg-[var(--bg-subtle)]"
                          aria-hidden="true"
                        >
                          {levels.map((bar, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full bg-[var(--text-primary)] transition-all duration-75"
                              style={{ height: `${Math.max(14, Math.round(bar * 100))}%` }}
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={handleCancelRecording}
                            className="btn-secondary min-h-[44px] text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleStopAndSummarize}
                            className="btn-primary min-h-[44px] text-xs"
                          >
                            <Square className="w-3.5 h-3.5" />
                            Stop & Summarize Recap
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            30-Second Voice Recap
                          </div>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">
                            Talk casually about your day — Gemini writes a clean journal entry below.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleStartRecording()}
                          disabled={isSummarizingVoice}
                          className="btn-secondary min-h-[44px] text-xs disabled:opacity-60"
                        >
                          <Mic className="w-4 h-4" />
                          {isSummarizingVoice ? 'Writing recap…' : 'Record 30s Voice Recap'}
                        </button>
                      </div>
                    )}

                    {voiceError && (
                      <div
                        role="alert"
                        className="p-3 rounded-[8px] bg-[var(--bg-subtle)] text-xs text-[var(--accent-urgent)] flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{voiceError}</span>
                      </div>
                    )}
                  </div>

                  {/* Manual Editable Recap Box */}
                  <div className="space-y-2">
                    <label
                      htmlFor="nightly-recap-textarea"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Day {selectedDay.dayNumber} journal note
                    </label>
                    <textarea
                      id="nightly-recap-textarea"
                      rows={5}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder="Write or record what stood out today — classes, food, places visited, or cultural lessons…"
                      className="input-field min-h-[130px] py-3 leading-relaxed resize-y scrollbar-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div>
                        {existingEntry && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteJournalEntry(selectedDay.dateIso);
                              setDraftText('');
                            }}
                            className="btn-ghost text-xs text-[var(--accent-urgent)] -ml-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete recap
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {savedNotice && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-done)]">
                            <Check className="w-3.5 h-3.5" />
                            Saved
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleManualSave}
                          disabled={!draftText.trim() || isSummarizingVoice}
                          className="btn-primary min-h-[44px] text-xs disabled:opacity-50"
                        >
                          Save Recap
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Grounded Sources Strip */}
                  <div className="surface-subtle p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Grounded Trip Sources
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {journalEntries.length} nightly{' '}
                        {journalEntries.length === 1 ? 'recap' : 'recaps'} · {visitedCount}{' '}
                        visited spots · {expenses.length} logged{' '}
                        {expenses.length === 1 ? 'expense' : 'expenses'} · 9 Setsunan classes +
                        Uji & Awaji trips
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGenerateReport()}
                      className="btn-primary min-h-[44px] text-xs shrink-0"
                    >
                      {isGeneratingReport ? (
                        <>
                          <Square className="w-3.5 h-3.5" />
                          Stop Generating
                        </>
                      ) : (
                        <>
                          <FileText className="w-4 h-4" />
                          Generate CIT-U Reflection Report
                        </>
                      )}
                    </button>
                  </div>

                  {reportError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs text-[var(--accent-urgent)] flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{reportError}</span>
                    </div>
                  )}

                  {reportMarkdown ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyMarkdown()}
                          className="btn-secondary min-h-[44px] text-xs"
                        >
                          {copiedReport ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Markdown
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadMd}
                          className="btn-secondary min-h-[44px] text-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download .md
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            printMarkdownInCleanFrame(reportMarkdown, profile.displayName)
                          }
                          className="btn-secondary min-h-[44px] text-xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print / Save PDF
                        </button>
                      </div>

                      <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
                        <MessageContent content={reportMarkdown} />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-6 text-center space-y-2">
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        Ready to draft your CIT-U Post-Program Reflection & 6-Slide Outline
                      </div>
                      <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                        Save a few nightly recaps first for richer personal stories, or click{' '}
                        <strong>Generate CIT-U Reflection Report</strong> now to draft an outline
                        grounded in your real Setsunan schedule and excursions.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
