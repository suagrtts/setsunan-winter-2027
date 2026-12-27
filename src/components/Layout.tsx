import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Cloud,
  Compass,
  HardDrive,
  Languages,
  Luggage,
  Moon,
  Sun,
  TrainFront,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { motion } from 'framer-motion';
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
  meta?: string;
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

function computeCountdownLabel(now: Date): { primary: string; secondary: string } {
  const start = new Date(PROGRAM_INFO.departureIsoJst).getTime();
  const end = new Date(PROGRAM_INFO.endIsoJst).getTime();
  const current = now.getTime();

  if (current < start) {
    const diffMs = start - current;
    const totalHours = Math.floor(diffMs / 3_600_000);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return {
      primary: `${days}d ${String(hours).padStart(2, '0')}h`,
      secondary: 'to Osaka',
    };
  }
  if (current <= end) {
    const dayIdx = Math.min(13, Math.floor((current - start) / 86_400_000) + 1);
    return {
      primary: `Day ${dayIdx}/13`,
      secondary: 'In Osaka',
    };
  }
  return {
    primary: 'Completed',
    secondary: "Kansai '27",
  };
}

function BrandMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="var(--btn-emerald-bg)" />
      <path
        d="M16 44V20M16 32H48M48 20V44"
        stroke="#F9F8F4"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="16" cy="32" r="4.5" fill="#F9F8F4" />
      <circle
        cx="32"
        cy="32"
        r="5.5"
        fill="var(--btn-vermilion-bg)"
        stroke="#F9F8F4"
        strokeWidth="2.5"
      />
      <circle cx="48" cy="32" r="4.5" fill="#F9F8F4" />
    </svg>
  );
}

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  const {
    user,
    profile,
    syncStatus,
    isCloudEnabled,
    openAuthModal,
    theme,
    toggleTheme,
    checklist,
    packingItems,
    cohortMessages,
  } = useTripStore();

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const remainingDeadlines = useMemo(
    () => checklist.filter((c) => !c.isDone).length,
    [checklist]
  );

  const packingPct = useMemo(() => {
    if (packingItems.length === 0) return 0;
    const packed = packingItems.filter((i) => i.isPacked).length;
    return Math.round((packed / packingItems.length) * 100);
  }, [packingItems]);

  const navItems: NavItemConfig[] = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Overview',
        mobileLabel: 'Home',
        icon: Compass,
        meta: remainingDeadlines > 0 ? `${remainingDeadlines} due` : 'Ready',
      },
      {
        id: 'itinerary',
        label: 'Itinerary',
        mobileLabel: 'Plan',
        icon: CalendarDays,
        meta: '13 days',
      },
      {
        id: 'transit',
        label: 'Transit',
        mobileLabel: 'Rail',
        icon: TrainFront,
        meta: 'KH05',
      },
      {
        id: 'budget',
        label: 'Budget',
        mobileLabel: 'Budget',
        icon: Wallet,
        meta: 'JPY⇄PHP',
      },
      {
        id: 'packing',
        label: 'Packing',
        mobileLabel: 'Pack',
        icon: Luggage,
        meta: `${packingPct}%`,
      },
      {
        id: 'toolkit',
        label: 'Toolkit & Cohort',
        mobileLabel: 'Tools',
        icon: Languages,
        meta: cohortMessages.length > 0 ? `${cohortMessages.length}` : undefined,
      },
    ],
    [cohortMessages.length, packingPct, remainingDeadlines]
  );

  const jstTime = formatZonedTime(now, 'Asia/Tokyo');
  const phtTime = formatZonedTime(now, 'Asia/Manila');
  const countdown = computeCountdownLabel(now);

  const syncLabel = user
    ? syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'error'
        ? 'Sync paused'
        : 'Cloud synced'
    : isCloudEnabled
      ? 'Local · Sign in'
      : 'Local mode';

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5 justify-between"
      >
        <div className="space-y-6">
          {/* Brand Header */}
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="w-full flex items-center gap-3 px-2 py-1.5 rounded-[10px] text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <BrandMark />
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight leading-tight text-[var(--text-primary)]">
                {PROGRAM_INFO.brandShort}
              </div>
              <div className="text-xs text-[var(--text-muted)] truncate">
                Setsunan Winter 2027
              </div>
            </div>
          </button>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full min-h-[44px] px-3 rounded-[10px] flex items-center justify-between gap-2 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.2 : 1.9} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.meta && (
                      <span
                        className={`font-mono-data text-[11px] tabular-nums ${
                          isActive ? 'text-[var(--accent-emerald)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {item.meta}
                      </span>
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="rail-station-dot"
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="w-1.5 h-1.5 rounded-full bg-[var(--accent-emerald)]"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Rail Utility Controls */}
        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={openAuthModal}
            className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2.5 text-left cursor-pointer"
          >
            {user ? (
              <Cloud className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" strokeWidth={2} />
            ) : (
              <HardDrive className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={2} />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {user ? profile.displayName : 'Sync Account'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">{syncLabel}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-full min-h-[44px] px-3 rounded-[10px] hover:bg-[var(--bg-subtle)] transition-colors flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={2} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={2} />
              )}
              <span>{theme === 'dark' ? 'Washi Light Mode' : 'Sumi Dark Mode'}</span>
            </span>
            <span className="font-mono-data text-[11px] text-[var(--text-muted)] uppercase">
              {theme}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            {/* Mobile Brand */}
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="flex lg:hidden items-center gap-2.5 min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BrandMark />
              <div className="text-left">
                <div className="text-sm font-bold leading-tight whitespace-nowrap">
                  {PROGRAM_INFO.brandShort}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] leading-tight whitespace-nowrap">
                  Osaka · Jan 17–29
                </div>
              </div>
            </button>

            {/* Live Dual Timezone & Countdown Pill */}
            <div className="hidden sm:flex items-center gap-2 lg:gap-3 min-w-0 shrink-0">
              <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs whitespace-nowrap shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-emerald)] shrink-0" />
                  <span className="text-[var(--text-muted)] font-medium">
                    <span className="hidden lg:inline">Osaka </span>JST
                  </span>
                  <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                    {jstTime}
                  </span>
                </span>
                <span className="hidden lg:inline text-[var(--border-strong)]" aria-hidden="true">
                  |
                </span>
                <span className="hidden lg:inline-flex items-center gap-1.5">
                  <span className="text-[var(--text-muted)] font-medium">Cebu PHT</span>
                  <span className="font-mono-data font-medium text-[var(--text-secondary)]">
                    {phtTime}
                  </span>
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] text-xs whitespace-nowrap shrink-0">
                <span className="font-mono-data font-semibold text-[var(--accent-vermilion)]">
                  {countdown.primary}
                </span>
                <span className="hidden lg:inline text-[var(--accent-vermilion)] font-medium">
                  {countdown.secondary}
                </span>
              </div>
            </div>

            {/* Compact mobile countdown + quick actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="flex sm:hidden items-center gap-1 px-2.5 py-1.5 rounded-[10px] bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] whitespace-nowrap">
                <span className="font-mono-data text-[11px] font-semibold text-[var(--accent-vermilion)]">
                  {countdown.primary}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="lg:hidden min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-[18px] h-[18px]" strokeWidth={2} />
                ) : (
                  <Moon className="w-[18px] h-[18px]" strokeWidth={2} />
                )}
              </button>

              <button
                type="button"
                onClick={openAuthModal}
                aria-label="Account and cloud sync"
                className="min-h-[44px] min-w-[44px] sm:px-3.5 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <UserCircle2
                  className={`w-[18px] h-[18px] shrink-0 ${
                    user ? 'text-[var(--accent-emerald)]' : 'text-[var(--text-secondary)]'
                  }`}
                  strokeWidth={2}
                />
                <span className="hidden sm:inline whitespace-nowrap">
                  {user ? profile.displayName : 'Sign In / Sync'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (6 crisp >=44px targets) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 max-w-lg mx-auto px-1 py-1">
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
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[10px] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.2 : 1.85} />
                <span className="text-[10.5px] font-semibold leading-none tracking-tight">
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
