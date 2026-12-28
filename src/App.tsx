import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Languages, Users } from 'lucide-react';
import type { AppTab, ToolkitSubTab } from './data/tripData';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
import { CommandPalette } from './components/CommandPalette';
import { PrintCheatSheet } from './components/PrintCheatSheet';
import { TripAssistantDrawer } from './components/TripAssistantDrawer';
import { GetMeHomeModal } from './components/transit/GetMeHomeModal';
import { SignageCheckpointDeck } from './components/transit/SignageCheckpointDeck';
import { ReflectionReportModal } from './components/ReflectionReportModal';
import { PresentationCoachModal } from './components/itinerary/PresentationCoachModal';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ItineraryView } from './components/ItineraryView';
import { TransitView } from './components/TransitView';
import { BudgetView } from './components/BudgetView';
import { PackingView } from './components/PackingView';
import { ToolkitView } from './components/ToolkitView';
import { CohortHubView } from './components/CohortHubView';
import { useTripStore } from './lib/store';

const TAB_SHORTCUT_ORDER: AppTab[] = [
  'overview',
  'itinerary',
  'transit',
  'budget',
  'packing',
  'toolkit',
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [toolkitSubTab, setToolkitSubTab] = useState<ToolkitSubTab>('toolkit');
  const shouldReduceMotion = useReducedMotion();
  const {
    user,
    authLoading,
    cohortMessages,
    authModalOpen,
    commandPaletteOpen,
    printSheetOpen,
    flywireDrawerOpen,
    assistantOpen,
    getMeHomeOpen,
    checkpointDeckOpen,
    reportModalOpen,
    presentationCoachOpen,
  } = useTripStore();

  const handleNavigateTab = useCallback((tab: AppTab, subTab?: ToolkitSubTab) => {
    setActiveTab(tab);
    if (tab === 'toolkit' && subTab) {
      setToolkitSubTab(subTab);
    }
    window.scrollTo({ top: 0, behavior: shouldReduceMotion ? 'auto' : 'smooth' });
  }, [shouldReduceMotion]);

  // Global desktop 1-6 tab shortcuts (ignored in form fields or when any overlay is open)
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        authModalOpen ||
        commandPaletteOpen ||
        printSheetOpen ||
        flywireDrawerOpen ||
        assistantOpen ||
        getMeHomeOpen ||
        checkpointDeckOpen ||
        reportModalOpen ||
        presentationCoachOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      // Yield 1/2/3 keys when the SM-2 flashcard practice card is actively being graded
      if (
        activeTab === 'toolkit' &&
        toolkitSubTab === 'toolkit' &&
        (e.key === '1' || e.key === '2' || e.key === '3') &&
        document.querySelector('[data-sm2-grading="true"]')
      ) {
        return;
      }
      const idx = Number(e.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < TAB_SHORTCUT_ORDER.length) {
        e.preventDefault();
        handleNavigateTab(TAB_SHORTCUT_ORDER[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    assistantOpen,
    authModalOpen,
    checkpointDeckOpen,
    commandPaletteOpen,
    flywireDrawerOpen,
    getMeHomeOpen,
    handleNavigateTab,
    presentationCoachOpen,
    printSheetOpen,
    reportModalOpen,
    toolkitSubTab,
    user,
  ]);

  if (authLoading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-muted)] flex items-center justify-center">
        <span className="text-sm font-medium">Loading…</span>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <>
      <Layout activeTab={activeTab} onSelectTab={(tab) => handleNavigateTab(tab)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab === 'toolkit' ? `toolkit-${toolkitSubTab}` : activeTab}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -3 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'overview' && (
              <OverviewDashboard onNavigateTab={handleNavigateTab} />
            )}
            {activeTab === 'itinerary' && (
              <ItineraryView onNavigateTab={handleNavigateTab} />
            )}
            {activeTab === 'transit' && <TransitView />}
            {activeTab === 'budget' && <BudgetView />}
            {activeTab === 'packing' && <PackingView />}
            {activeTab === 'toolkit' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Japanese Phrases and Group Board"
                    className="inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-subtle)] max-w-full w-full sm:w-auto"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'toolkit'}
                      onClick={() => setToolkitSubTab('toolkit')}
                      className={`flex-1 sm:flex-initial min-h-[44px] px-3 sm:px-4 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'toolkit'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Languages className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">Japanese Phrases</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'cohort'}
                      onClick={() => setToolkitSubTab('cohort')}
                      className={`flex-1 sm:flex-initial min-h-[44px] px-3 sm:px-4 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'cohort'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Users className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">Group Board</span>
                      <span className="font-mono-data text-xs text-[var(--text-muted)] shrink-0">
                        {cohortMessages.length}
                      </span>
                    </button>
                  </div>
                </div>

                {toolkitSubTab === 'toolkit' ? <ToolkitView /> : <CohortHubView />}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Layout>

      <CommandPalette onNavigateTab={handleNavigateTab} />
      <TripAssistantDrawer activeTab={activeTab} onNavigateTab={handleNavigateTab} />
      <GetMeHomeModal />
      <SignageCheckpointDeck />
      <ReflectionReportModal />
      <PresentationCoachModal />
      <PrintCheatSheet />
      <AuthModal />
    </>
  );
}
