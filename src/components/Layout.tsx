import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CalendarDays,
  Cloud,
  Compass,
  Languages,
  LogOut,
  Luggage,
  MessageSquare,
  Moon,
  Search,
  Sun,
  TrainFront,
  User,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { PROGRAM_INFO, type AppTab } from '../data/tripData';
import { useTripStore } from '../lib/store';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  count?: number;
}

function formatZonedTime(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '--:--';
  }
}

function computeCountdownCompact(now: Date): string {
  const start = new Date(PROGRAM_INFO.departureIsoJst).getTime();
  const end = new Date(PROGRAM_INFO.endIsoJst).getTime();
  const current = now.getTime();

  if (current < start) {
    const days = Math.max(0, Math.floor((start - current) / 86_400_000));
    return `${days}d left`;
  }
  if (current <= end) {
    const dayIdx = Math.min(13, Math.floor((current - start) / 86_400_000) + 1);
    return `Day ${dayIdx}/13`;
  }
  return 'Completed';
}

function BrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="var(--ink-solid-bg)" />
      <path
        d="M18 44V20M18 32H46M46 20V44"
        stroke="var(--ink-solid-fg)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="32"
        r="4.5"
        fill="var(--accent-urgent)"
        stroke="var(--ink-solid-fg)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  const {
    profile,
    syncStatus,
    openAuthModal,
    openCommandPalette,
    commandPaletteOpen,
    closeCommandPalette,
    assistantOpen,
    openAssistant,
    closeAssistant,
    signOut,
    theme,
    toggleTheme,
    checklist,
    liveWeather,
    isOffline,
  } = useTripStore();

  const shouldReduceMotion = useReducedMotion();
  const [now, setNow] = useState<Date>(() => new Date());
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global Cmd+J / Ctrl+J shortcut for Trip Assistant
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (commandPaletteOpen) {
          closeCommandPalette();
        }
        if (assistantOpen) {
          closeAssistant();
        } else {
          openAssistant();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assistantOpen, closeAssistant, closeCommandPalette, commandPaletteOpen, openAssistant]);

  const remainingDeadlines = useMemo(
    () => checklist.filter((c) => !c.isDone).length,
    [checklist]
  );

  const navItems: NavItemConfig[] = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Home',
        mobileLabel: 'Home',
        icon: Compass,
        count: remainingDeadlines > 0 ? remainingDeadlines : undefined,
      },
      {
        id: 'itinerary',
        label: 'Schedule',
        mobileLabel: 'Schedule',
        icon: CalendarDays,
      },
      {
        id: 'transit',
        label: 'Trains & Maps',
        mobileLabel: 'Trains',
        icon: TrainFront,
      },
      {
        id: 'budget',
        label: 'Budget',
        mobileLabel: 'Budget',
        icon: Wallet,
      },
      {
        id: 'packing',
        label: 'Packing',
        mobileLabel: 'Packing',
        icon: Luggage,
      },
      {
        id: 'toolkit',
        label: 'Phrases & Group',
        mobileLabel: 'Group',
        icon: Languages,
      },
    ],
    [remainingDeadlines]
  );

  const jstTime = formatZonedTime(now, 'Asia/Tokyo');
  const phtTime = formatZonedTime(now, 'Asia/Manila');
  const countdownText = computeCountdownCompact(now);

  const syncLabel =
    syncStatus === 'syncing'
      ? 'Saving…'
      : syncStatus === 'error'
        ? 'Offline copy'
        : 'Saved online';

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)] no-print">
      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-[236px] lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-5 justify-between"
      >
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[8px] text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <BrandMark />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold tracking-tight leading-tight text-[var(--text-primary)]">
                {PROGRAM_INFO.brandShort}
              </div>
              <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                Osaka Winter 2027
              </div>
            </div>
          </button>

          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full min-h-[44px] px-3 rounded-[9px] flex items-center justify-between gap-2 text-[13.5px] transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 520, damping: 38 }
                      }
                      className="absolute inset-0 rounded-[9px] bg-[var(--bg-active)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                      strokeWidth={isActive ? 2 : 1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="relative z-10 font-mono-data text-[11px] text-[var(--text-muted)] shrink-0">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Rail Quiet Controls */}
        <div className="space-y-1 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={openAuthModal}
            className="w-full min-h-[44px] px-2.5 py-2 rounded-[9px] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Cloud className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                {profile.displayName}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">{syncLabel}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-full min-h-[44px] px-2.5 rounded-[9px] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.75} />
            )}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] px-2.5 rounded-[9px] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Quiet Monochrome Offline Bar (visible ONLY when offline) */}
        {isOffline && (
          <div
            role="status"
            className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs"
          >
            <div className="max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-10 py-2 flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Offline · Showing saved trip info</span>
            </div>
          </div>
        )}

        {/* Scroll-Aware Frosted Top Bar */}
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur-md transition-[border-color,background-color] duration-200 ${
            isScrolled
              ? 'border-[var(--border-default)] bg-[var(--bg-canvas)]/88'
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/82'
          }`}
        >
          <div className="max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-10 h-14 sm:h-16 flex items-center justify-between gap-3">
            {/* Mobile Brand */}
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="flex lg:hidden items-center gap-2 min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BrandMark />
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                {PROGRAM_INFO.brandShort}
              </span>
            </button>

            {/* Plain-Text Inline Time, Live Osaka Temp & Countdown Readout */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--text-muted)] whitespace-nowrap shrink-0">
              <span>
                Osaka{' '}
                <span className="font-mono-data font-medium text-[var(--text-primary)]">
                  {jstTime}
                </span>{' '}
                JST
              </span>
              {liveWeather && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="font-mono-data font-medium text-[var(--text-secondary)]"
                    title={`${liveWeather.condition} in Osaka`}
                  >
                    {liveWeather.tempC}°C
                  </span>
                </>
              )}
              <span className="hidden xl:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden xl:inline">
                Cebu{' '}
                <span className="font-mono-data text-[var(--text-secondary)]">{phtTime}</span> PHT
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-data font-medium text-[var(--text-secondary)]">
                {countdownText}
              </span>
            </div>

            {/* Right Minimal Controls: Search ⌘K + Theme (mobile) + Account */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <span className="sm:hidden font-mono-data text-xs text-[var(--text-muted)] whitespace-nowrap pr-1">
                {countdownText}
              </span>

              <button
                type="button"
                onClick={openCommandPalette}
                aria-label="Open quick search (Cmd+K)"
                className="min-h-[44px] min-w-[44px] sm:px-3 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                <span className="hidden md:inline">Search</span>
                <kbd className="hidden md:inline font-mono-data text-[10.5px] text-[var(--text-muted)]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => openAssistant()}
                aria-label="Open Trip Assistant (Cmd+J)"
                className="min-h-[44px] min-w-[44px] sm:px-3 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                <span className="hidden sm:inline">Ask AI</span>
                <kbd className="hidden lg:inline font-mono-data text-[10.5px] text-[var(--text-muted)]">
                  ⌘J
                </kbd>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="lg:hidden min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
                ) : (
                  <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={openAuthModal}
                aria-label="Account settings"
                className="min-h-[44px] min-w-[44px] sm:px-3 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-[8px] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <User className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="hidden sm:inline text-[var(--text-primary)]">
                  {profile.displayName}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-10 pt-7 pb-28 lg:pb-16">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 max-w-lg mx-auto px-1 pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[50px] pt-1.5 pb-1 flex flex-col items-center justify-center gap-1 rounded-[8px] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 520, damping: 38 }
                    }
                    className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-[var(--text-primary)]"
                  />
                )}
                <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.1 : 1.75} />
                <span className="text-[10.5px] leading-none tracking-tight">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
