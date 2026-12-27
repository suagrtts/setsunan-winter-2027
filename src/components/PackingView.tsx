import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BatteryWarning,
  Check,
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
import { LuggageWeightCard } from './packing/LuggageWeightCard';

type PackingCategory = PackingItem['category'];

const PACKING_CATEGORIES: PackingCategory[] = [
  'Documents',
  'Winter Layering',
  'Tech & Power',
  'Toiletries & Meds',
  'Extras',
];

const QUICK_WEIGHTS_G = [100, 250, 500, 1000];

function formatItemWeight(grams: number): string {
  if (grams <= 0) return '0g';
  if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
  return `${grams}g`;
}

function bagLabel(bag: PackingItem['bag']): string {
  if (bag === 'carry-on') return 'Carry-On';
  if (bag === 'worn') return 'Worn';
  return 'Check-In';
}

function WarningIcon({ id }: { id: string }) {
  if (id === 'powerbank') {
    return (
      <BatteryWarning
        className="w-4 h-4 shrink-0 mt-0.5"
        strokeWidth={2}
        style={{ color: 'var(--accent-vermilion)' }}
      />
    );
  }
  if (id === 'plugs') {
    return (
      <Plug
        className="w-4 h-4 shrink-0 mt-0.5"
        strokeWidth={2}
        style={{ color: 'var(--accent-amber)' }}
      />
    );
  }
  if (id === 'meds') {
    return (
      <ShieldAlert
        className="w-4 h-4 shrink-0 mt-0.5"
        strokeWidth={2}
        style={{ color: 'var(--accent-vermilion)' }}
      />
    );
  }
  return (
    <Wind
      className="w-4 h-4 shrink-0 mt-0.5"
      strokeWidth={2}
      style={{ color: 'var(--accent-jr-blue)' }}
    />
  );
}

export function PackingView() {
  const {
    packingItems,
    togglePackingItem,
    togglePackingEssential,
    addPackingItem,
    deletePackingItem,
    resetPackingItems,
    user,
    syncStatus,
    openAuthModal,
  } = useTripStore();

  const prefersReduced = useReducedMotion();

  const [weightMode, setWeightMode] = useState<'packed' | 'all'>('packed');
  const [selectedCategory, setSelectedCategory] = useState<'All' | PackingCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [unpackedOnly, setUnpackedOnly] = useState(false);
  const [essentialsOnly, setEssentialsOnly] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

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
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (unpackedOnly && item.isPacked) return false;
      if (essentialsOnly && !item.isEssential) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [essentialsOnly, packingItems, searchQuery, selectedCategory, unpackedOnly]);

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
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Winter Packing Checklist
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {PROGRAM_INFO.climateNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!user) openAuthModal();
            }}
            className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Cloud
              className="w-4 h-4 shrink-0"
              strokeWidth={2}
              style={{
                color:
                  syncStatus === 'synced'
                    ? 'var(--accent-emerald)'
                    : 'var(--text-muted)',
              }}
            />
            <span>{user ? 'Cloud synced' : 'Saved locally · Sign in to sync'}</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className={confirmReset ? 'btn-primary !text-xs !px-3.5' : 'btn-secondary !text-xs !px-3.5'}
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
            <span>{confirmReset ? 'Confirm Reset List?' : 'Reset Defaults'}</span>
          </button>
        </div>
      </div>

      {/* Hero Bento: Animated Progress Ring + Live Luggage Weight Estimator */}
      <LuggageWeightCard
        items={packingItems}
        weightMode={weightMode}
        onChangeWeightMode={setWeightMode}
      />

      {/* Explicit Japan Flight, Plug, Medication & Winter Warnings */}
      <section aria-label="Critical Japan Packing Warnings" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PACKING_WARNINGS.map((warn) => {
          const isUrgent = warn.id === 'powerbank' || warn.id === 'meds';
          const isCold = warn.id === 'awaji_cold';
          return (
            <div
              key={warn.id}
              className="rounded-2xl border p-4 flex items-start gap-2.5 min-w-0"
              style={
                isUrgent
                  ? {
                      backgroundColor: 'var(--accent-vermilion-soft)',
                      borderColor: 'var(--accent-vermilion-border)',
                    }
                  : isCold
                    ? {
                        backgroundColor: 'var(--accent-jr-blue-soft)',
                        borderColor: 'var(--accent-jr-blue-border)',
                      }
                    : {
                        backgroundColor: 'var(--accent-amber-soft)',
                        borderColor: 'var(--accent-amber-border)',
                      }
              }
            >
              <WarningIcon id={warn.id} />
              <div className="min-w-0 space-y-1">
                <h2 className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                  {warn.title}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {warn.detail}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Checklist & Quick-Add Card */}
      <section aria-label="Packing Items List" className="surface-card p-5 sm:p-6 space-y-5 min-w-0">
        {/* Quick-Add Custom Item Form */}
        <form onSubmit={handleAddItem} className="surface-subtle p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Add Custom Item
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              Optional weight updates your luggage limit live
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="pack-item-title"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
                placeholder="e.g., Hand warmers (Kairo), Camera, Fleece"
                className="input-field !bg-[var(--bg-surface)]"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="pack-item-category"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="pack-item-bag"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
                <option value="worn">Worn</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="pack-item-weight"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
                <button
                  type="submit"
                  className={justAdded ? 'btn-emerald shrink-0' : 'btn-primary shrink-0'}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={2.4} />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" strokeWidth={2.2} />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)] mr-1">Quick weight:</span>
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

            <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={newEssential}
                onChange={(e) => setNewEssential(e.target.checked)}
                className="w-4 h-4 accent-[var(--btn-emerald-bg)] rounded"
              />
              <span>Mark as Essential</span>
            </label>
          </div>

          {addError && (
            <p
              role="alert"
              className="text-xs font-semibold"
              style={{ color: 'var(--accent-vermilion)' }}
            >
              {addError}
            </p>
          )}
        </form>

        {/* Category Filter Tabs + Search + Quick Filters */}
        <div className="space-y-3">
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Filter packing list by category"
          >
            {(['All', ...PACKING_CATEGORIES] as const).map((cat) => {
              const subset =
                cat === 'All'
                  ? packingItems
                  : packingItems.filter((i) => i.category === cat);
              const done = subset.filter((i) => i.isPacked).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-emerald-soft)',
                          borderColor: 'var(--accent-emerald-border)',
                          color: 'var(--accent-emerald)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span>{cat}</span>
                  <span className="font-mono-data tabular-nums opacity-80">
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
                strokeWidth={2}
              />
              <label htmlFor="packing-search" className="sr-only">
                Search packing items
              </label>
              <input
                id="packing-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items (e.g., Heattech, passport, power bank…)"
                className="input-field !pl-9"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setUnpackedOnly((v) => !v)}
                aria-pressed={unpackedOnly}
                className="min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer"
                style={
                  unpackedOnly
                    ? {
                        backgroundColor: 'var(--accent-emerald-soft)',
                        borderColor: 'var(--accent-emerald-border)',
                        color: 'var(--accent-emerald)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                Unpacked only
              </button>

              <button
                type="button"
                onClick={() => setEssentialsOnly((v) => !v)}
                aria-pressed={essentialsOnly}
                className="min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                style={
                  essentialsOnly
                    ? {
                        backgroundColor: 'var(--accent-amber-soft)',
                        borderColor: 'var(--accent-amber-border)',
                        color: 'var(--accent-amber)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <Star className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Essentials</span>
              </button>
            </div>
          </div>
        </div>

        {/* Checklist Rows */}
        {filteredItems.length === 0 ? (
          <div className="surface-subtle p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No matching packing items
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Clear your filters or add a custom item above.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {filteredItems.map((item) => (
                <motion.li
                  key={item.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  {/* Primary Toggle Hit Target */}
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
                              backgroundColor: 'var(--btn-emerald-bg)',
                              borderColor: 'var(--btn-emerald-bg)',
                              color: '#ffffff',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                            }
                      }
                      aria-hidden="true"
                    >
                      {item.isPacked && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className={`text-sm font-semibold leading-snug ${
                            item.isPacked
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          {item.category}
                        </span>
                        <span
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                          style={
                            item.bag === 'carry-on'
                              ? {
                                  backgroundColor: 'var(--accent-jr-blue-soft)',
                                  color: 'var(--accent-jr-blue)',
                                }
                              : item.bag === 'worn'
                                ? {
                                    backgroundColor: 'var(--accent-emerald-soft)',
                                    color: 'var(--accent-emerald)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-subtle)',
                                    color: 'var(--text-muted)',
                                  }
                          }
                        >
                          {bagLabel(item.bag)}
                        </span>
                        <span className="text-[11px] font-mono-data tabular-nums text-[var(--text-muted)]">
                          {formatItemWeight(item.weightG)}
                        </span>
                      </div>

                      {item.note && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {item.note}
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Secondary Actions: Essential + Delete */}
                  <div className="flex items-center gap-1 shrink-0">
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
                      className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                      style={{
                        color: item.isEssential
                          ? 'var(--accent-amber)'
                          : 'var(--text-muted)',
                      }}
                    >
                      <Star
                        className="w-4 h-4"
                        strokeWidth={2}
                        fill={item.isEssential ? 'currentColor' : 'none'}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => deletePackingItem(item.id)}
                      aria-label={`Delete ${item.title} from packing list`}
                      className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-vermilion)] hover:bg-[var(--accent-vermilion-soft)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={2} />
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
