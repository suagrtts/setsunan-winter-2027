import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Camera,
  Coins,
  CreditCard,
  Languages,
  LocateFixed,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  Moon,
  Navigation,
  Printer,
  Search,
  ShoppingBag,
  Signpost,
  Sun,
  TrainFront,
  Users,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import {
  FREE_TIME_ROUTES,
  ITINERARY_DAYS,
  KEY_LOCATIONS,
  PHRASEBOOK_ENTRIES,
  type AppTab,
  type ToolkitSubTab,
} from '../data/tripData';
import { dispatchFocusSection, useTripStore } from '../lib/store';

interface CommandPaletteProps {
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}

interface PaletteItem {
  id: string;
  group: 'Quick Actions' | '13-Day Schedule' | 'Trains & Places' | 'Japanese Phrases' | 'Trip Assistant';
  title: string;
  subtitle: string;
  meta?: string;
  searchText: string;
  speakJp?: string;
  icon: 'action' | 'schedule' | 'transit' | 'place' | 'phrase' | 'print' | 'theme' | 'logout' | 'budget' | 'assistant' | 'home_gps' | 'signage' | 'coins' | 'camera' | 'journal' | 'speech' | 'basket' | 'checkin' | 'splitwise';
  onSelect: () => void;
}

function speakJapaneseText(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const jpVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
    if (jpVoice) utterance.voice = jpVoice;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function CommandPalette({ onNavigateTab }: CommandPaletteProps) {
  const {
    commandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
    setActiveDayId,
    openFlywireDrawer,
    openPrintSheet,
    openAssistant,
    openGetMeHome,
    openCheckpointDeck,
    openReportModal,
    openPresentationCoach,
    theme,
    toggleTheme,
    signOut,
  } = useTripStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sectionJumpTimersRef = useRef<number[]>([]);

  const clearSectionJumpTimers = useCallback(() => {
    sectionJumpTimersRef.current.forEach((id) => window.clearTimeout(id));
    sectionJumpTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearSectionJumpTimers();
    };
  }, [clearSectionJumpTimers]);

  const jumpToSection = useCallback(
    (tab: AppTab, sectionId: string, subTab?: ToolkitSubTab) => {
      clearSectionJumpTimers();
      closeCommandPalette();
      onNavigateTab(tab, subTab);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const scrollBehavior: ScrollBehavior = prefersReduced ? 'auto' : 'smooth';

      // Poll cleanly across AnimatePresence mode="wait" tab transition (~160ms).
      // Dispatch inside rAF AND after 90ms so newly mounted views whose passive useEffect
      // attaches after initial DOM commit always receive the idempotent expand event.
      let attempts = 0;
      let dispatchedEarly = false;
      const maxAttempts = 16;
      const tryFocusAndScroll = () => {
        attempts += 1;
        const el = document.getElementById(sectionId);
        if (el) {
          dispatchFocusSection(sectionId);
          window.requestAnimationFrame(() => {
            dispatchFocusSection(sectionId);
            const scrollTimer = window.setTimeout(() => {
              dispatchFocusSection(sectionId);
              const liveEl = document.getElementById(sectionId);
              liveEl?.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
            }, 90);
            sectionJumpTimersRef.current.push(scrollTimer);
          });
          return;
        }
        if (!dispatchedEarly && attempts >= 4) {
          dispatchedEarly = true;
          dispatchFocusSection(sectionId);
        }
        if (attempts < maxAttempts) {
          const nextTimer = window.setTimeout(tryFocusAndScroll, 65);
          sectionJumpTimersRef.current.push(nextTimer);
        } else {
          dispatchFocusSection(sectionId);
        }
      };

      const startTimer = window.setTimeout(tryFocusAndScroll, 40);
      sectionJumpTimersRef.current.push(startTimer);
    },
    [clearSectionJumpTimers, closeCommandPalette, onNavigateTab]
  );

  // Global Cmd+K / Ctrl+K shortcut (instant 0ms open — UX Law #20)
  // Capture-phase Escape ensures CommandPalette always closes first over underlying modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (commandPaletteOpen) {
          closeCommandPalette();
        } else {
          openCommandPalette();
        }
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeCommandPalette();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closeCommandPalette, commandPaletteOpen, openCommandPalette]);

  // Reset & focus immediately when opened
  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      setSpeakingId(null);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [commandPaletteOpen]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-get-home',
        group: 'Quick Actions',
        title: 'Get Me Back to Noe Dorm NOW (GPS & Last Train)',
        subtitle: 'Live last-train countdown, GPS route home, and Osaka Taxi Rescue card',
        meta: 'GPS',
        searchText: 'get me home gps lost last train shuden taxi rescue noe dorm night back',
        icon: 'home_gps',
        onSelect: () => {
          closeCommandPalette();
          openGetMeHome();
        },
      },
      {
        id: 'act-checkpoints',
        group: 'Quick Actions',
        title: 'Match-Your-Eyes Station Checkpoint Guide',
        subtitle: 'Offline Japanese signage cards for KIX → Dorm & Dorm → Setsunan',
        meta: 'Signs',
        searchText: 'station checkpoint signage kix cars 1-4 keihan local bus stop 3 neyagawashi offline guide',
        icon: 'signage',
        onSelect: () => {
          closeCommandPalette();
          openCheckpointDeck();
        },
      },
      {
        id: 'act-coins',
        group: 'Quick Actions',
        title: 'Japanese Coin-Clearer Helper',
        subtitle: 'Visual ¥1–¥500 coin guide, smart change calculator, and register speed drill',
        meta: 'Coins',
        searchText: 'coins yen 1 5 10 50 100 500 change clearer register cashier conbini',
        icon: 'coins',
        onSelect: () => {
          jumpToSection('toolkit', 'japanese-coin-helper', 'toolkit');
        },
      },
      {
        id: 'act-camera-lens',
        group: 'Quick Actions',
        title: 'Decode Dorm Washer / Trash / Food Label (Camera AI)',
        subtitle: 'Snap a photo of appliances, Osaka trash marks, pork/allergens, or medicine boxes',
        meta: 'Lens',
        searchText: 'decode washer dryer ac remote trash bin pork allergen food label medicine camera lens ai photo',
        icon: 'camera',
        onSelect: () => {
          closeCommandPalette();
          openAssistant(
            'Decode the Japanese buttons on this dorm washing machine, dryer, or AC/heater remote. Tell me which buttons to press and which to avoid.',
            'appliance'
          );
        },
      },
      {
        id: 'act-journal-report',
        group: 'Quick Actions',
        title: '30s Nightly Voice Journal & CIT-U Report',
        subtitle: 'Record daily recaps and generate your CIT-U reflection report & slide outline',
        meta: 'Journal',
        searchText: 'nightly voice journal recap report cit-u reflection slides summary diary',
        icon: 'journal',
        onSelect: () => {
          closeCommandPalette();
          openReportModal();
        },
      },
      {
        id: 'act-speech-coach',
        group: 'Quick Actions',
        title: 'Jan 28 Japanese Presentation Coach (AI)',
        subtitle: 'Draft your Setsunan final speech, rehearse with cue cards, and grade pronunciation',
        meta: 'Speech',
        searchText: 'jan 28 japanese presentation speech coach kamada fujimoto rehearse pronunciation teleprompter',
        icon: 'speech',
        onSelect: () => {
          closeCommandPalette();
          openPresentationCoach();
        },
      },
      {
        id: 'act-group-checkin',
        group: 'Quick Actions',
        title: 'Check In on Kansai Map ("I\'m at...")',
        subtitle: 'Drop a 2-hour pin on the live rail map so classmates know where you are',
        meta: 'Map',
        searchText: 'check in checkin where is the group map beacon pin dorm dotonbori umeda kyoto setsunan live location',
        icon: 'checkin',
        onSelect: () => {
          jumpToSection('transit', 'group-checkin-bar');
        },
      },
      {
        id: 'act-group-settle-up',
        group: 'Quick Actions',
        title: '12-Student Group Splitwise & GCash Settle-Up',
        subtitle: 'Log shared group bills and simplify IOUs into minimum GCash transfers',
        meta: 'Splitwise',
        searchText: '12 student group splitwise gcash settle up shared bill iou transfer owe paid by',
        icon: 'splitwise',
        onSelect: () => {
          jumpToSection('budget', 'group-settle-up');
        },
      },
      {
        id: 'act-tax-free-basket',
        group: 'Quick Actions',
        title: 'Tax-Free ¥5,500 Shopping Basket',
        subtitle: 'Track in-store haul toward ¥5,500 10% Tax-Free and return suitcase weight',
        meta: 'Tax-Free',
        searchText: 'tax free 5500 basket don quijote shopping haul souvenir return weight',
        icon: 'basket',
        onSelect: () => {
          jumpToSection('budget', 'tax-free-basket');
        },
      },
      {
        id: 'act-ai',
        group: 'Quick Actions',
        title: 'Ask Trip Assistant (Gemini)',
        subtitle: 'Ask about schedules, trains, budgets, or translate a Japanese photo',
        meta: '⌘J',
        searchText: 'ai assistant gemini chat ask translate photo menu help question',
        icon: 'assistant',
        onSelect: () => {
          closeCommandPalette();
          openAssistant();
        },
      },
      {
        id: 'act-flywire',
        group: 'Quick Actions',
        title: 'Open Flywire ¥85,000 Payment Guide',
        subtitle: 'Copy 85000 JPY and invoice WINTER2027 · Due Jan 9',
        meta: 'Action',
        searchText: 'flywire pay payment fee 85000 winter2027 invoice receipt',
        icon: 'action',
        onSelect: () => {
          closeCommandPalette();
          onNavigateTab('overview');
          openFlywireDrawer();
        },
      },
      {
        id: 'act-print',
        group: 'Quick Actions',
        title: 'Print / Save Offline Pocket Cheat Sheet',
        subtitle: '1-page PDF with dorm address, campus bus, trains, and 110/119',
        meta: 'PDF',
        searchText: 'print pdf cheat sheet offline pocket emergency address dorm',
        icon: 'print',
        onSelect: () => {
          closeCommandPalette();
          openPrintSheet();
        },
      },
      {
        id: 'act-split',
        group: 'Quick Actions',
        title: 'Split a Group Bill & Convert Yen',
        subtitle: 'Divide restaurant totals for classmates and log your share',
        meta: 'Budget',
        searchText: 'split bill group dinner budget yen php converter expense csv',
        icon: 'budget',
        onSelect: () => {
          closeCommandPalette();
          onNavigateTab('budget');
        },
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Change display appearance',
        meta: theme === 'dark' ? 'Light' : 'Dark',
        searchText: 'theme dark light mode appearance switch',
        icon: 'theme',
        onSelect: () => {
          toggleTheme();
          closeCommandPalette();
        },
      },
      {
        id: 'act-signout',
        group: 'Quick Actions',
        title: 'Sign Out',
        subtitle: 'Lock trip info and return to sign-in page',
        meta: 'Account',
        searchText: 'sign out logout lock account',
        icon: 'logout',
        onSelect: () => {
          closeCommandPalette();
          void signOut();
        },
      },
    ];

    const days: PaletteItem[] = ITINERARY_DAYS.map((day) => ({
      id: `day-${day.dateIso}`,
      group: '13-Day Schedule',
      title: `Day ${day.dayNumber} · ${day.shortDate} (${day.weekday}) — ${day.title}`,
      subtitle: `${day.freeTimePlan.area} · ${day.officialSessions.map((s) => s.title).join(', ')}`,
      meta: day.shortDate,
      searchText: `${day.title} ${day.shortDate} ${day.weekday} day ${day.dayNumber} ${day.freeTimePlan.area} ${day.freeTimePlan.headline} ${day.officialSessions.map((s) => `${s.title} ${s.instructor ?? ''} ${s.location}`).join(' ')}`.toLowerCase(),
      icon: 'schedule',
      onSelect: () => {
        setActiveDayId(day.dateIso);
        closeCommandPalette();
        onNavigateTab('itinerary');
      },
    }));

    const places: PaletteItem[] = Object.values(KEY_LOCATIONS).map((loc) => ({
      id: `loc-${loc.id}`,
      group: 'Trains & Places',
      title: `${loc.nameEn} (${loc.label})`,
      subtitle: `${loc.nameJp} · ${loc.stationNote}`,
      meta: 'Address',
      searchText: `${loc.label} ${loc.nameEn} ${loc.nameJp} ${loc.addressEn} ${loc.addressJp} ${loc.stationNote} noe dorm campus airport kix setsunan`.toLowerCase(),
      icon: 'place',
      onSelect: () => {
        closeCommandPalette();
        onNavigateTab('transit');
      },
    }));

    const routes: PaletteItem[] = FREE_TIME_ROUTES.map((r) => ({
      id: `route-${r.id}`,
      group: 'Trains & Places',
      title: r.destination,
      subtitle: `${r.routeSummary} · ~${r.durationMin}`,
      meta: `¥${r.fareJpy}`,
      searchText: `${r.destination} ${r.destinationJp} ${r.area} ${r.routeSummary} ${r.bestFor} ${r.linkedDay ?? ''}`.toLowerCase(),
      icon: 'transit',
      onSelect: () => {
        closeCommandPalette();
        onNavigateTab('transit');
      },
    }));

    const phrases: PaletteItem[] = PHRASEBOOK_ENTRIES.map((p) => ({
      id: `phrase-${p.id}`,
      group: 'Japanese Phrases',
      title: p.english,
      subtitle: `${p.japanese} · ${p.romaji}`,
      meta: p.category,
      searchText: `${p.english} ${p.japanese} ${p.kana} ${p.romaji} ${p.category} ${p.contextNote}`.toLowerCase(),
      speakJp: p.japanese,
      icon: 'phrase',
      onSelect: () => {
        closeCommandPalette();
        onNavigateTab('toolkit', 'toolkit');
      },
    }));

    return [...actions, ...days, ...places, ...routes, ...phrases];
  }, [
    closeCommandPalette,
    jumpToSection,
    onNavigateTab,
    openAssistant,
    openCheckpointDeck,
    openFlywireDrawer,
    openGetMeHome,
    openPresentationCoach,
    openPrintSheet,
    openReportModal,
    setActiveDayId,
    signOut,
    theme,
    toggleTheme,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Focused default view: Quick Actions + first 3 key schedule highlights + top 3 phrases
      const quick = allItems.filter((i) => i.group === 'Quick Actions');
      const keyDays = allItems.filter(
        (i) =>
          i.id === 'day-2027-01-17' ||
          i.id === 'day-2027-01-21' ||
          i.id === 'day-2027-01-24' ||
          i.id === 'day-2027-01-26'
      );
      const topPlaces = allItems.filter(
        (i) => i.id === 'loc-dorm' || i.id === 'loc-campus'
      );
      return [...quick, ...keyDays, ...topPlaces];
    }

    const terms = q.split(/\s+/).filter(Boolean);
    const matches = allItems
      .filter((item) =>
        terms.every(
          (t) =>
            item.title.toLowerCase().includes(t) ||
            item.subtitle.toLowerCase().includes(t) ||
            item.searchText.includes(t)
        )
      )
      .slice(0, 17);

    const askFallback: PaletteItem = {
      id: `ask-ai-${q}`,
      group: 'Trip Assistant',
      title: `Ask Kansai AI about "${query.trim()}"`,
      subtitle: 'Get a trip-aware answer grounded in your Osaka schedule, trains, and budget',
      meta: 'Ask AI',
      searchText: q,
      icon: 'assistant',
      onSelect: () => {
        const promptText = query.trim();
        closeCommandPalette();
        openAssistant(promptText);
      },
    };

    return [...matches, askFallback];
  }, [allItems, closeCommandPalette, openAssistant, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredItems.length > 0
            ? (prev - 1 + filteredItems.length) % filteredItems.length
            : 0
        );
      } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
        e.preventDefault();
        filteredItems[selectedIndex].onSelect();
      }
    },
    [filteredItems, selectedIndex]
  );

  // Scroll selected item into view when arrow-navigating
  useEffect(() => {
    if (!commandPaletteOpen || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${selectedIndex}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [commandPaletteOpen, selectedIndex]);

  if (!commandPaletteOpen) return null;

  // Group results cleanly preserving order
  const groups: { name: PaletteItem['group']; items: { item: PaletteItem; flatIndex: number }[] }[] = [];
  filteredItems.forEach((item, idx) => {
    let bucket = groups.find((g) => g.name === item.group);
    if (!bucket) {
      bucket = { name: item.group, items: [] };
      groups.push(bucket);
    }
    bucket.items.push({ item, flatIndex: idx });
  });

  const renderIcon = (kind: PaletteItem['icon']) => {
    switch (kind) {
      case 'schedule':
        return <CalendarDays className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'transit':
        return <TrainFront className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'place':
        return <MapPin className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'phrase':
        return <Languages className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'print':
        return <Printer className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'budget':
        return <Wallet className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'theme':
        return theme === 'dark' ? (
          <Sun className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
        ) : (
          <Moon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
        );
      case 'logout':
        return <LogOut className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'assistant':
        return <MessageSquare className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'home_gps':
        return <Navigation className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'signage':
        return <Signpost className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'coins':
        return <Coins className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'camera':
        return <Camera className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'journal':
        return <BookOpen className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'speech':
        return <Mic className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'basket':
        return <ShoppingBag className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'checkin':
        return <LocateFixed className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      case 'splitwise':
        return <Users className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
      default:
        return <CreditCard className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center pt-[8vh] sm:pt-[10vh] px-3 sm:px-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and actions"
    >
      <div
        onClick={closeCommandPalette}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <div className="relative z-10 w-full max-w-xl surface-modal overflow-hidden flex flex-col max-h-[76dvh]">
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-4 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search days, Uji, Noe Station, Japanese phrases, or actions…"
            aria-label="Search trip guide"
            className="flex-1 min-h-[52px] bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={closeCommandPalette}
            aria-label="Close search"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-3">
          {groups.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No matching days, places, phrases, or actions for “{query}”.
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.name} className="space-y-0.5">
                <div className="px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {group.name}
                </div>
                {group.items.map(({ item, flatIndex }) => {
                  const isActive = flatIndex === selectedIndex;
                  return (
                    <div
                      key={item.id}
                      data-palette-index={flatIndex}
                      onMouseEnter={() => setSelectedIndex(flatIndex)}
                      className={`flex items-center gap-1 rounded-[10px] transition-colors ${
                        isActive ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={item.onSelect}
                        className="flex-1 min-w-0 min-h-[48px] px-3 py-2 text-left flex items-center gap-3 cursor-pointer"
                      >
                        {renderIcon(item.icon)}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate font-jp mt-0.5">
                            {item.subtitle}
                          </div>
                        </div>
                        {item.meta && !item.speakJp && (
                          <span className="font-mono-data text-[11px] text-[var(--text-muted)] shrink-0">
                            {item.meta}
                          </span>
                        )}
                      </button>

                      {item.speakJp && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const ok = speakJapaneseText(item.speakJp!);
                            if (ok) {
                              setSpeakingId(item.id);
                              window.setTimeout(
                                () => setSpeakingId((cur) => (cur === item.id ? null : cur)),
                                1800
                              );
                            }
                          }}
                          aria-label={`Speak Japanese: ${item.title}`}
                          className="min-h-[44px] px-3 mr-1 rounded-[8px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{speakingId === item.id ? 'Playing' : 'Speak JP'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Quiet Footer Hint */}
        <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="font-mono-data">1–6 Tabs · ⌘K Search · ⌘J Ask AI</span>
        </div>
      </div>
    </div>
  );
}
