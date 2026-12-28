import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Languages, Users } from 'lucide-react';
import type { AppTab, ToolkitSubTab } from './data/tripData';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
import { CommandPalette } from './components/CommandPalette';
import { PrintCheatSheet } from './components/PrintCheatSheet';
import { TripAssistantDrawer } from './components/TripAssistantDrawer';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ItineraryView } from './components/ItineraryView';
import { TransitView } from './components/TransitView';
import { BudgetView } from './components/BudgetView';
import { PackingView } from './components/PackingView';
import { ToolkitView } from './components/ToolkitView';
import { CohortHubView } from './components/CohortHubView';
import { useTripStore } from './lib/store';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [toolkitSubTab, setToolkitSubTab] = useState<ToolkitSubTab>('toolkit');
  const { user, authLoading, cohortMessages } = useTripStore();

  const handleNavigateTab = useCallback((tab: AppTab, subTab?: ToolkitSubTab) => {
    setActiveTab(tab);
    if (tab === 'toolkit' && subTab) {
      setToolkitSubTab(subTab);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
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
                    className="inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-subtle)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'toolkit'}
                      onClick={() => setToolkitSubTab('toolkit')}
                      className={`min-h-[44px] px-4 rounded-[7px] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'toolkit'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Languages className="w-4 h-4" strokeWidth={1.75} />
                      Japanese Phrases
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'cohort'}
                      onClick={() => setToolkitSubTab('cohort')}
                      className={`min-h-[44px] px-4 rounded-[7px] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'cohort'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Users className="w-4 h-4" strokeWidth={1.75} />
                      Group Board
                      <span className="font-mono-data text-xs text-[var(--text-muted)]">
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
      <PrintCheatSheet />
      <AuthModal />
    </>
  );
}
