import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Languages, Users } from 'lucide-react';
import type { AppTab, ToolkitSubTab } from './data/tripData';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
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
  const { cohortMessages } = useTripStore();

  const handleNavigateTab = useCallback((tab: AppTab, subTab?: ToolkitSubTab) => {
    setActiveTab(tab);
    if (tab === 'toolkit' && subTab) {
      setToolkitSubTab(subTab);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <>
      <Layout activeTab={activeTab} onSelectTab={(tab) => handleNavigateTab(tab)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab === 'toolkit' ? `toolkit-${toolkitSubTab}` : activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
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
                {/* Crisp Sub-Switcher for Survival Toolkit & CIT-U Cohort Hub */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Toolkit and Cohort sections"
                    className="inline-flex items-center p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-default)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'toolkit'}
                      onClick={() => setToolkitSubTab('toolkit')}
                      className={`min-h-[44px] px-4 rounded-[8px] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'toolkit'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Languages className="w-4 h-4 text-[var(--accent-emerald)]" />
                      Survival Toolkit
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolkitSubTab === 'cohort'}
                      onClick={() => setToolkitSubTab('cohort')}
                      className={`min-h-[44px] px-4 rounded-[8px] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        toolkitSubTab === 'cohort'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Users className="w-4 h-4 text-[var(--accent-vermilion)]" />
                      CIT-U Cohort Hub
                      <span className="font-mono-data text-[11px] px-1.5 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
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

      <AuthModal />
    </>
  );
}
