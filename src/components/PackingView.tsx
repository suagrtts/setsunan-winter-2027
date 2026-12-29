import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Backpack,
  BatteryWarning,
  Check,
  ChevronDown,
  Cloud,
  Plug,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  Wind,
} from 'lucide-react';
import { PACKING_WARNINGS, PROGRAM_INFO } from '../data/tripData';
import { useTripStore, type PackingItem } from '../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../lib/userStorage';
import {
  isReturnHaulItem,
  LuggageWeightCard,
  type FlightDirectionMode,
} from './packing/LuggageWeightCard';

type PackingCategory = PackingItem['category'];

const PACKING_CATEGORIES: PackingCategory[] = [
  'Documents',
  'Winter Layering',
  'Tech & Power',
  'Toiletries & Meds',
  'Extras',
];

const PACKING_CATEGORY_LABELS: Record<PackingCategory, string> = {
  Documents: 'Documents',
  'Winter Layering': 'Winter Clothes',
  'Tech & Power': 'Tech & Chargers',
  'Toiletries & Meds': 'Toiletries & Meds',
  Extras: 'Other Items',
};

const QUICK_WEIGHTS_G = [100, 250, 500, 1000];

interface DaypackEssential {
  id: string;
  label: string;
  detail: string;
}

const DAYPACK_ESSENTIALS: DaypackEssential[] = [
  {
    id: 'icoca',
    label: 'ICOCA / Welcome Suica',
    detail: 'Check balance before leaving Noe Station',
  },
  {
    id: 'powerbank',
    label: 'Power Bank + Cable',
    detail: 'Cold Osaka air drains phone batteries quickly',
  },
  {
    id: 'gloves_scarf',
    label: 'Gloves & Scarf',
    detail: 'Strong river & coastal wind in Uji and Awaji Island',
  },
  {
    id: 'passport',
    label: 'Physical Passport',
    detail: 'Required by law & needed for 10% Tax-Free shopping',
  },
  {
    id: 'cash_coins',
    label: '¥3,000–¥5,000 Cash & Coins',
    detail: 'For Uji matcha stalls, shrines, and small local shops',
  },
  {
    id: 'umbrella',
    label: 'Folding Umbrella',
    detail: 'Light winter drizzle protection on full-day trips',
  },
];

const BAG_FILTER_OPTIONS: Array<{ key: 'all' | PackingItem['bag']; label: string }> = [
  { key: 'all', label: 'All Bags' },
  { key: 'check-in', label: 'Check-In' },
  { key: 'carry-on', label: 'Carry-On' },
  { key: 'worn', label: 'Wearing' },
];

function sanitizeDaypackChecked(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) out[k] = true;
  }
  return out;
}

function formatItemWeight(grams: number): string {
  if (grams <= 0) return '0g';
  if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
  return `${grams}g`;
}

function bagLabel(bag: PackingItem['bag']): string {
  if (bag === 'carry-on') return 'Carry-On';
  if (bag === 'worn') return 'Wearing';
  return 'Check-In';
}

function ReminderIcon({ id }: { id: string }) {
  const isSafety = id === 'powerbank' || id === 'meds';
  const style = isSafety ? { color: 'var(--accent-urgent)' } : undefined;
  const cls = `w-4 h-4 shrink-0 mt-0.5 ${isSafety ? '' : 'text-[var(--text-muted)]'}`;

  if (id === 'powerbank') return <BatteryWarning className={cls} style={style} strokeWidth={1.9} />;
  if (id === 'plugs') return <Plug className={cls} strokeWidth={1.9} />;
  if (id === 'meds') return <ShieldAlert className={cls} style={style} strokeWidth={1.9} />;
  return <Wind className={cls} strokeWidth={1.9} />;
}

export function PackingView() {
  const {
    user,
    packingItems,
    togglePackingItem,
    togglePackingEssential,
    addPackingItem,
    deletePackingItem,
    resetPackingItems,
    syncStatus,
  } = useTripStore();

  const userId = user?.id ?? null;
  const prefersReduced = useReducedMotion();

  const [weightMode, setWeightMode] = useState<'packed' | 'all'>('packed');
  const [flightDirection, setFlightDirection] =
    useState<FlightDirectionMode>('going');
  const [extraSouvenirsKg, setExtraSouvenirsKg] = useState<number>(0);
  const [selectedBag, setSelectedBag] = useState<'all' | PackingItem['bag']>('all');
  const [selectedCategory, setSelectedCategory] = useState<'All' | PackingCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [unpackedOnly, setUnpackedOnly] = useState(false);
  const [essentialsOnly, setEssentialsOnly] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [daypackOpen, setDaypackOpen] = useState(false);
  const [daypackChecked, setDaypackChecked] = useState<Record<string, boolean>>(() =>
    sanitizeDaypackChecked(readUserJson(userId, 'daypack', {}))
  );
  const [addFormOpen, setAddFormOpen] = useState(false);

  // Re-hydrate user-scoped daypack checklist on account switch or cloud vault sync
  useEffect(() => {
    if (!userId) {
      setDaypackChecked({});
      return;
    }
    setDaypackChecked(sanitizeDaypackChecked(readUserJson(userId, 'daypack', {})));
  }, [userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setDaypackChecked({});
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      setDaypackChecked(sanitizeDaypackChecked(readUserJson(userId, 'daypack', {})));
    });
  }, [userId]);

  const daypackDoneCount = DAYPACK_ESSENTIALS.filter((d) => daypackChecked[d.id]).length;

  const toggleDaypackItem = (id: string) => {
    const next = { ...daypackChecked, [id]: !daypackChecked[id] };
    setDaypackChecked(next);
    writeUserJson(userId, 'daypack', next);
  };

  const clearDaypackChecked = () => {
    setDaypackChecked({});
    writeUserJson(userId, 'daypack', {});
  };

  // Quick-add custom item state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<PackingCategory>('Extras');
  const [newBag, setNewBag] = useState<PackingItem['bag']>('check-in');
  const [newWeightStr, setNewWeightStr] = useState('250');
  const [newEssential, setNewEssential] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packingItems.filter((item) => {
      if (selectedBag !== 'all' && item.bag !== selectedBag) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (unpackedOnly && item.isPacked) return false;
      if (essentialsOnly && !item.isEssential) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [essentialsOnly, packingItems, searchQuery, selectedBag, selectedCategory, unpackedOnly]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) {
      setAddError('Enter an item name to add to your packing list.');
      return;
    }
    const weightG = Math.max(0, Math.round(Number(newWeightStr) || 0));
    addPackingItem({
      title: clean,
      category: newCategory,
      bag: newBag,
      weightG,
      isEssential: newEssential,
    });
    setNewTitle('');
    setNewWeightStr('250');
    setNewEssential(false);
    setAddError(null);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    resetPackingItems();
    setConfirmReset(false);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Winter Packing List
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {PROGRAM_INFO.climateNote}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Private · Only you
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Cloud className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
            <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Synced'}</span>
          </span>

          <button
            type="button"
            onClick={handleReset}
            className={
              confirmReset
                ? 'btn-primary !text-xs !px-3.5'
                : 'btn-secondary !text-xs !px-3.5'
            }
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
            <span>{confirmReset ? 'Confirm Reset?' : 'Reset List'}</span>
          </button>
        </div>
      </div>

      {/* Hero Bento: Progress Ring + Live Luggage Weight Estimator */}
      <LuggageWeightCard
        items={packingItems}
        weightMode={weightMode}
        onChangeWeightMode={setWeightMode}
        flightDirection={flightDirection}
        onChangeFlightDirection={setFlightDirection}
        extraSouvenirsKg={extraSouvenirsKg}
        onChangeExtraSouvenirsKg={setExtraSouvenirsKg}
      />

      {/* Consolidated Calm Neutral Japan Packing Reminders (Zero Colored Boxes) */}
      <section aria-label="Japan Packing Reminders" className="surface-card p-5 sm:p-6 min-w-0">
        <button
          type="button"
          onClick={() => setRemindersOpen((v) => !v)}
          aria-expanded={remindersOpen}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert
              className="w-4 h-4 mt-0.5 shrink-0"
              strokeWidth={1.9}
              style={{ color: 'var(--accent-urgent)' }}
            />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Important Packing Reminders
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Power banks in carry-on · Type-A 100V plugs · Cold medicine check · Awaji Island wind
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              remindersOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {remindersOpen && (
          <ul className="mt-4 pt-3 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {PACKING_WARNINGS.map((warn) => (
              <li key={warn.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                <ReminderIcon id={warn.id} />
                <div className="min-w-0">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    {warn.title}
                  </span>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {warn.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Collapsible Field Trip Daypack Check (Uji & Awaji) */}
      <section aria-label="Field Trip Daypack Check" className="surface-card p-5 sm:p-6 min-w-0">
        <button
          type="button"
          onClick={() => setDaypackOpen((v) => !v)}
          aria-expanded={daypackOpen}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Backpack
              className="w-4 h-4 mt-0.5 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.9}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Field Trip Daypack (Uji & Awaji)
                </h2>
                <span className="text-xs font-mono-data tabular-nums text-[var(--text-muted)]">
                  {daypackDoneCount}/{DAYPACK_ESSENTIALS.length} ready
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Quick morning check before leaving the dorm on excursion days
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              daypackOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {daypackOpen && (
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DAYPACK_ESSENTIALS.map((entry) => {
                const checked = Boolean(daypackChecked[entry.id]);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => toggleDaypackItem(entry.id)}
                    aria-pressed={checked}
                    className="min-h-[44px] p-3 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-active)] transition-colors flex items-start gap-2.5 text-left cursor-pointer"
                  >
                    <span
                      className="w-5 h-5 mt-0.5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors"
                      style={
                        checked
                          ? {
                              backgroundColor: 'var(--ink-solid-bg)',
                              borderColor: 'var(--ink-solid-bg)',
                              color: 'var(--ink-solid-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                            }
                      }
                      aria-hidden="true"
                    >
                      {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0">
                      <span
                        className={`text-sm font-medium block leading-snug ${
                          checked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {entry.label}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] block mt-0.5">
                        {entry.detail}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {daypackDoneCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearDaypackChecked}
                  className="btn-ghost !text-xs !px-3"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>Clear daypack check</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Checklist Card */}
      <section aria-label="Packing Items List" className="surface-card p-6 sm:p-7 space-y-5 min-w-0">
        {/* Header + Progressive Disclosure "+ Add item" */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Packing List
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Tap any item to pack it and recalculate your bag weight live.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAddFormOpen((v) => !v)}
            aria-expanded={addFormOpen}
            className={addFormOpen ? 'btn-secondary !text-xs !px-3.5' : 'btn-primary !text-xs !px-3.5'}
          >
            <Plus
              className={`w-4 h-4 transition-transform duration-150 ${
                addFormOpen ? 'rotate-45' : ''
              }`}
              strokeWidth={2}
            />
            <span>{addFormOpen ? 'Close Form' : 'Add Item'}</span>
          </button>
        </div>

        {/* Expandable Quick-Add Custom Item Form */}
        {addFormOpen && (
          <form onSubmit={handleAddItem} className="surface-subtle p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="pack-item-title"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Item Name
                </label>
                <input
                  id="pack-item-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="e.g., Hand warmers (Kairo), Camera"
                  className="input-field !bg-[var(--bg-surface)]"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="pack-item-category"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Category
                </label>
                <select
                  id="pack-item-category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as PackingCategory)}
                  className="input-field !bg-[var(--bg-surface)] cursor-pointer"
                >
                  {PACKING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {PACKING_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="pack-item-bag"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Bag
                </label>
                <select
                  id="pack-item-bag"
                  value={newBag}
                  onChange={(e) => setNewBag(e.target.value as PackingItem['bag'])}
                  className="input-field !bg-[var(--bg-surface)] cursor-pointer"
                >
                  <option value="check-in">Check-In</option>
                  <option value="carry-on">Carry-On</option>
                  <option value="worn">Wearing</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="pack-item-weight"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Weight (grams)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="pack-item-weight"
                    type="number"
                    min="0"
                    step="10"
                    value={newWeightStr}
                    onChange={(e) => setNewWeightStr(e.target.value)}
                    className="input-field !bg-[var(--bg-surface)] font-mono-data tabular-nums"
                  />
                  <button type="submit" className="btn-primary shrink-0">
                    {justAdded ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={2.2} />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" strokeWidth={2} />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--text-muted)] mr-1">Quick weight:</span>
                {QUICK_WEIGHTS_G.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setNewWeightStr(String(g))}
                    className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-mono-data text-[var(--text-secondary)] cursor-pointer transition-colors"
                  >
                    {g >= 1000 ? `${g / 1000}kg` : `${g}g`}
                  </button>
                ))}
              </div>

              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none px-1">
                <input
                  type="checkbox"
                  checked={newEssential}
                  onChange={(e) => setNewEssential(e.target.checked)}
                  className="w-4 h-4 accent-[var(--ink-solid-bg)] rounded"
                />
                <span>Mark as must-have</span>
              </label>
            </div>

            {addError && (
              <p
                role="alert"
                className="text-xs font-medium"
                style={{ color: 'var(--accent-urgent)' }}
              >
                {addError}
              </p>
            )}
          </form>
        )}

        {/* Bag-by-Bag Filter + Category Tabs + Search + Quick Filters */}
        <div className="space-y-3">
          {/* Bag Filter Row */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter packing list by bag"
          >
            {BAG_FILTER_OPTIONS.map((opt) => {
              const count =
                opt.key === 'all'
                  ? packingItems.length
                  : packingItems.filter((i) => i.bag === opt.key).length;
              const active = selectedBag === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedBag(opt.key)}
                  aria-pressed={active}
                  className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--bg-active)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span>{opt.label}</span>
                  <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Filter packing list by category"
          >
            {(['All', ...PACKING_CATEGORIES] as const).map((cat) => {
              const subset = packingItems.filter((i) => {
                if (selectedBag !== 'all' && i.bag !== selectedBag) return false;
                return cat === 'All' || i.category === cat;
              });
              const done = subset.filter((i) => i.isPacked).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className="min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--bg-active)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span>{cat === 'All' ? 'All' : PACKING_CATEGORY_LABELS[cat]}</span>
                  <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                    {done}/{subset.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.9}
              />
              <label htmlFor="packing-search" className="sr-only">
                Search packing items
              </label>
              <input
                id="packing-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items (Heattech, passport, power bank…)"
                className="input-field !pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <button
                type="button"
                onClick={() => setUnpackedOnly((v) => !v)}
                aria-pressed={unpackedOnly}
                className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer"
                style={
                  unpackedOnly
                    ? {
                        backgroundColor: 'var(--bg-active)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                Not packed yet
              </button>

              <button
                type="button"
                onClick={() => setEssentialsOnly((v) => !v)}
                aria-pressed={essentialsOnly}
                className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5"
                style={
                  essentialsOnly
                    ? {
                        backgroundColor: 'var(--bg-active)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <Star className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>Must-haves</span>
              </button>
            </div>
          </div>
        </div>

        {/* Checklist Rows */}
        {filteredItems.length === 0 ? (
          <div className="border-t border-[var(--border-subtle)] pt-6 pb-2 text-center space-y-1.5">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No matching packing items
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Clear your filters or add a custom item above.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {filteredItems.map((item) => (
                <motion.li
                  key={item.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => togglePackingItem(item.id)}
                    aria-pressed={item.isPacked}
                    className="flex-1 min-w-0 min-h-[44px] py-1.5 px-2 -ml-2 rounded-[10px] hover:bg-[var(--bg-subtle)] transition-colors flex items-start gap-3 text-left cursor-pointer"
                  >
                    <span
                      className="w-5 h-5 mt-0.5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors"
                      style={
                        item.isPacked
                          ? {
                              backgroundColor: 'var(--ink-solid-bg)',
                              borderColor: 'var(--ink-solid-bg)',
                              color: 'var(--ink-solid-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                            }
                      }
                      aria-hidden="true"
                    >
                      {item.isPacked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-sm font-medium leading-snug block ${
                          item.isPacked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>

                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {PACKING_CATEGORY_LABELS[item.category]} · {bagLabel(item.bag)} ·{' '}
                        <span className="font-mono-data tabular-nums">
                          {formatItemWeight(item.weightG)}
                        </span>
                        {isReturnHaulItem(item) ? ' · Return haul' : ''}
                      </p>

                      {item.note && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {item.note}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePackingEssential(item.id)}
                      aria-pressed={item.isEssential}
                      aria-label={
                        item.isEssential
                          ? `Remove essential mark from ${item.title}`
                          : `Mark ${item.title} as essential`
                      }
                      title={item.isEssential ? 'Essential item' : 'Mark as essential'}
                      className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                      style={{
                        color: item.isEssential
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                      }}
                    >
                      <Star
                        className="w-4 h-4"
                        strokeWidth={1.9}
                        fill={item.isEssential ? 'currentColor' : 'none'}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => deletePackingItem(item.id)}
                      aria-label={`Delete ${item.title} from packing list`}
                      className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>
    </div>
  );
}
