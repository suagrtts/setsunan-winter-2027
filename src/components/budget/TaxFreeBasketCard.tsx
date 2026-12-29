import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Luggage,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  useTripStore,
  type ExpenseItem,
  type NewExpenseInput,
  type NewPackingInput,
} from '../../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../../lib/userStorage';
import { formatJpy, formatPhp } from './CurrencyConverterCard';

const TAX_FREE_THRESHOLD_JPY = 5500;

export type TaxFreeItemKind = 'general' | 'consumable';

interface TaxFreeBasketItem {
  id: string;
  name: string;
  priceJpy: number;
  kind: TaxFreeItemKind;
  weightG: number;
}

interface FinishConfirmation {
  netJpy: number;
  savedJpy: number;
  itemCount: number;
  addedWeightG: number;
}

function sanitizeBasket(raw: unknown): TaxFreeBasketItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is TaxFreeBasketItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as TaxFreeBasketItem).id === 'string' &&
      typeof (item as TaxFreeBasketItem).name === 'string' &&
      typeof (item as TaxFreeBasketItem).priceJpy === 'number' &&
      ((item as TaxFreeBasketItem).kind === 'general' ||
        (item as TaxFreeBasketItem).kind === 'consumable') &&
      typeof (item as TaxFreeBasketItem).weightG === 'number'
  );
}

function formatWeightKg(grams: number): string {
  return `${(grams / 1000).toFixed(2)} kg`;
}

function formatWeightShort(grams: number): string {
  if (grams <= 0) return '0g';
  if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
  return `${grams}g`;
}

interface TaxFreeBasketCardProps {
  fxRate: number;
  onLogExpense: (input: NewExpenseInput) => void;
  onAddPackingItem: (input: NewPackingInput) => void;
}

export function TaxFreeBasketCard({
  fxRate,
  onLogExpense,
  onAddPackingItem,
}: TaxFreeBasketCardProps) {
  const { user } = useTripStore();
  const userId = user?.id ?? null;

  const [items, setItems] = useState<TaxFreeBasketItem[]>(() =>
    sanitizeBasket(readUserJson(userId, 'tax_free_basket', []))
  );
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#tax-free-basket') {
      return true;
    }
    return sanitizeBasket(readUserJson(userId, 'tax_free_basket', [])).length > 0;
  });

  // Form inputs
  const [itemName, setItemName] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [kind, setKind] = useState<TaxFreeItemKind>('general');
  const [weightStr, setWeightStr] = useState('150');
  const [formError, setFormError] = useState<string | null>(null);

  // Finish Haul controls
  const [addToReturnSuitcase, setAddToReturnSuitcase] = useState(true);
  const [paymentMethod, setPaymentMethod] =
    useState<ExpenseItem['paymentMethod']>('Card');
  const [confirmation, setConfirmation] = useState<FinishConfirmation | null>(null);

  // Re-hydrate user-scoped basket on account switch or cloud vault sync
  useEffect(() => {
    setConfirmation(null);
    setFormError(null);
    if (!userId) {
      setItems([]);
      return;
    }
    const loaded = sanitizeBasket(readUserJson(userId, 'tax_free_basket', []));
    setItems(loaded);
    if (loaded.length > 0) setExpanded(true);
  }, [userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setItems([]);
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      const loaded = sanitizeBasket(readUserJson(userId, 'tax_free_basket', []));
      setItems(loaded);
    });
  }, [userId]);

  // Expand cleanly when jumped to via Command Palette or hash link
  useEffect(() => {
    const handleOpenEvent = () => setExpanded(true);
    const handleFocusSection = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === 'tax-free-basket') {
        setExpanded(true);
      }
    };
    const handleHashChange = () => {
      if (window.location.hash === '#tax-free-basket') {
        setExpanded(true);
      }
    };
    window.addEventListener('kansai27:open-tax-free-basket', handleOpenEvent);
    window.addEventListener('kansai27:focus-section', handleFocusSection);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('kansai27:open-tax-free-basket', handleOpenEvent);
      window.removeEventListener('kansai27:focus-section', handleFocusSection);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const summary = useMemo(() => {
    const grossJpy = items.reduce((sum, item) => sum + item.priceJpy, 0);
    const totalWeightG = items.reduce((sum, item) => sum + item.weightG, 0);
    const hasConsumables = items.some((item) => item.kind === 'consumable');
    const unlocked = grossJpy >= TAX_FREE_THRESHOLD_JPY;
    const remainingToUnlock = Math.max(0, TAX_FREE_THRESHOLD_JPY - grossJpy);
    const netJpy = unlocked ? Math.round(grossJpy / 1.1) : grossJpy;
    const savedJpy = unlocked ? Math.max(0, grossJpy - netJpy) : 0;
    const progressPct = Math.min(100, (grossJpy / TAX_FREE_THRESHOLD_JPY) * 100);
    return {
      grossJpy,
      totalWeightG,
      hasConsumables,
      unlocked,
      remainingToUnlock,
      netJpy,
      savedJpy,
      progressPct,
    };
  }, [items]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = itemName.trim();
    const parsedPrice = Number(priceStr.replace(/,/g, ''));
    const parsedWeight = Number(weightStr.replace(/,/g, ''));

    if (!cleanName) {
      setFormError('Enter an item name (e.g., Matcha KitKats, Uniqlo Heattech).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Enter a shelf price greater than ¥0.');
      return;
    }

    const weightG =
      Number.isFinite(parsedWeight) && parsedWeight >= 0
        ? Math.round(parsedWeight)
        : 150;

    const nextItem: TaxFreeBasketItem = {
      id: `tf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      priceJpy: Math.round(parsedPrice),
      kind,
      weightG,
    };

    const nextItems = [...items, nextItem];
    setItems(nextItems);
    writeUserJson(userId, 'tax_free_basket', nextItems);
    setItemName('');
    setPriceStr('');
    setWeightStr('150');
    setFormError(null);
    setConfirmation(null);
  };

  const handleRemoveItem = (id: string) => {
    const nextItems = items.filter((item) => item.id !== id);
    setItems(nextItems);
    writeUserJson(userId, 'tax_free_basket', nextItems);
  };

  const handleFinishHaul = () => {
    if (items.length === 0) return;

    const previewNames = items
      .slice(0, 2)
      .map((i) => i.name)
      .join(', ');
    const moreSuffix = items.length > 2 ? ` +${items.length - 2} more` : '';
    const itemSummary = `${previewNames}${moreSuffix}`;

    const expenseNotesParts = [itemSummary];
    if (summary.unlocked) {
      expenseNotesParts.push(
        `10% Tax-Free (saved ${formatJpy(summary.savedJpy)} off ${formatJpy(summary.grossJpy)})`
      );
    }
    if (summary.hasConsumables) {
      expenseNotesParts.push('Includes sealed consumables');
    }

    onLogExpense({
      title: summary.unlocked
        ? `Tax-Free Shopping Haul (${items.length} ${items.length === 1 ? 'item' : 'items'})`
        : `Shopping Haul (${items.length} ${items.length === 1 ? 'item' : 'items'})`,
      category: 'Sightseeing & Shopping',
      amountJpy: summary.netJpy,
      fxRate,
      spentDate: new Date().toISOString().slice(0, 10),
      paymentMethod,
      notes: expenseNotesParts.join(' · '),
    });

    const addedWeightG =
      addToReturnSuitcase && summary.totalWeightG > 0 ? summary.totalWeightG : 0;

    if (addedWeightG > 0) {
      onAddPackingItem({
        title: `Don Quijote / Souvenir Haul (${itemSummary})`,
        category: 'Extras',
        weightG: addedWeightG,
        bag: 'check-in',
        isEssential: false,
        note: 'Return haul · Added from Tax-Free Basket',
      });
    }

    setConfirmation({
      netJpy: summary.netJpy,
      savedJpy: summary.savedJpy,
      itemCount: items.length,
      addedWeightG,
    });
    setItems([]);
    writeUserJson(userId, 'tax_free_basket', []);
  };

  return (
    <section
      id="tax-free-basket"
      aria-label="Tax-Free ¥5,500 Shopping Basket"
      className="surface-card p-6 sm:p-7 min-w-0"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <ShoppingBag
            className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
            strokeWidth={1.9}
          />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
              Tax-Free ¥5,500 Basket
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
              {items.length === 0
                ? 'Add in-store items to hit 10% Tax-Free & track return suitcase weight'
                : summary.unlocked
                  ? `${items.length} ${items.length === 1 ? 'item' : 'items'} · Tax-Free unlocked · Net ${formatJpy(summary.netJpy)} (+${formatWeightKg(summary.totalWeightG)})`
                  : `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${formatJpy(summary.grossJpy)} / ¥5,500 (${formatJpy(summary.remainingToUnlock)} more)`}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {expanded && (
        <div className="mt-5 pt-5 border-t border-[var(--border-subtle)] space-y-5">
          {/* Live ¥5,500 Progress Bar */}
          <div className="space-y-2" aria-live="polite">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="text-[var(--text-primary)] flex items-center gap-1.5">
                {summary.unlocked ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      strokeWidth={2.4}
                      style={{ color: 'var(--accent-done)' }}
                    />
                    <span>
                      Tax-Free unlocked · Net price{' '}
                      <strong className="font-mono-data tabular-nums">
                        {formatJpy(summary.netJpy)}
                      </strong>{' '}
                      <span className="font-mono-data tabular-nums text-[var(--text-secondary)]">
                        ({formatPhp(summary.netJpy * fxRate)})
                      </span>{' '}
                      · Saves{' '}
                      <strong className="font-mono-data tabular-nums">
                        {formatJpy(summary.savedJpy)}
                      </strong>
                    </span>
                  </>
                ) : (
                  <span className="text-[var(--text-secondary)]">
                    Add{' '}
                    <strong className="font-mono-data tabular-nums text-[var(--text-primary)]">
                      {formatJpy(summary.remainingToUnlock)}
                    </strong>{' '}
                    more at this store to unlock 10% Tax-Free (saves ¥500+)
                  </span>
                )}
              </span>

              <span className="font-mono-data tabular-nums text-[var(--text-muted)] shrink-0">
                {formatJpy(summary.grossJpy)} / ¥5,500
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${summary.progressPct}%`,
                  backgroundColor: 'var(--ink-solid-bg)',
                }}
              />
            </div>

            {summary.hasConsumables && (
              <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 pt-1">
                <Package
                  className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                  strokeWidth={1.9}
                />
                <span>
                  Keep sealed Tax-Free consumables unopened until you leave Japan.
                </span>
              </p>
            )}
          </div>

          {/* Fast In-Store Item Entry Form */}
          <form onSubmit={handleAddItem} className="surface-subtle p-4 space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label
                  htmlFor="taxfree-item-name"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Item Name
                </label>
                <input
                  id="taxfree-item-name"
                  type="text"
                  value={itemName}
                  onChange={(e) => {
                    setItemName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Matcha KitKats, Uniqlo Heattech"
                  className="input-field !bg-[var(--bg-surface)]"
                />
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="taxfree-item-price"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Shelf Price (JPY)
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="font-mono-data text-sm text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 select-none"
                  >
                    ¥
                  </span>
                  <input
                    id="taxfree-item-price"
                    type="text"
                    inputMode="decimal"
                    value={priceStr}
                    onChange={(e) => {
                      setPriceStr(e.target.value.replace(/[^0-9.]/g, ''));
                      if (formError) setFormError(null);
                    }}
                    placeholder="2400"
                    className="input-field !bg-[var(--bg-surface)] !pl-7 font-mono-data tabular-nums"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="taxfree-item-weight"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Est. Weight (g)
                </label>
                <input
                  id="taxfree-item-weight"
                  type="number"
                  min="0"
                  step="50"
                  value={weightStr}
                  onChange={(e) => setWeightStr(e.target.value)}
                  placeholder="150"
                  className="input-field !bg-[var(--bg-surface)] font-mono-data tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Tax-Free item category"
              >
                {(
                  [
                    { key: 'general', label: 'General Goods' },
                    { key: 'consumable', label: 'Consumables (Sealed)' },
                  ] as const
                ).map((opt) => {
                  const active = kind === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setKind(opt.key)}
                      aria-pressed={active}
                      className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer"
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
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button type="submit" className="btn-primary !text-xs !px-4 shrink-0">
                <Plus className="w-4 h-4" strokeWidth={2} />
                <span>Add to Basket</span>
              </button>
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs font-medium"
                style={{ color: 'var(--accent-urgent)' }}
              >
                {formError}
              </p>
            )}
          </form>

          {/* Post-Haul Confirmation */}
          {confirmation && (
            <div
              role="status"
              aria-live="polite"
              className="surface-subtle p-4 flex items-start gap-2.5 text-xs text-[var(--text-primary)]"
            >
              <Check
                className="w-4 h-4 mt-0.5 shrink-0"
                strokeWidth={2.4}
                style={{ color: 'var(--accent-done)' }}
              />
              <p className="leading-relaxed tabular-nums">
                Logged{' '}
                <strong className="font-mono-data">{formatJpy(confirmation.netJpy)}</strong>{' '}
                ({confirmation.itemCount}{' '}
                {confirmation.itemCount === 1 ? 'item' : 'items'}
                {confirmation.savedJpy > 0
                  ? `, saved ${formatJpy(confirmation.savedJpy)} Tax-Free`
                  : ''}
                ) to Your Expenses
                {confirmation.addedWeightG > 0
                  ? ` and added +${formatWeightKg(confirmation.addedWeightG)} to your Return Suitcase in Packing.`
                  : '.'}
              </p>
            </div>
          )}

          {/* Basket Items List */}
          {items.length > 0 ? (
            <div className="space-y-4">
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {item.kind === 'consumable'
                          ? 'Consumables (Sealed)'
                          : 'General Goods'}{' '}
                        ·{' '}
                        <span className="font-mono-data tabular-nums">
                          {formatWeightShort(item.weightG)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono-data font-semibold tabular-nums text-[var(--text-primary)]">
                        {formatJpy(item.priceJpy)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        aria-label={`Remove ${item.name} from Tax-Free basket`}
                        className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Finish Haul Checkout Strip */}
              <div className="surface-subtle p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-xs text-[var(--text-muted)] block">
                      {summary.unlocked ? 'Tax-Free Net Total' : 'Current Shelf Total'}
                    </span>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 tabular-nums">
                      <span className="text-2xl font-semibold font-mono-data text-[var(--text-primary)]">
                        {formatJpy(summary.netJpy)}
                      </span>
                      <span className="text-sm font-mono-data text-[var(--text-secondary)]">
                        ({formatPhp(summary.netJpy * fxRate)})
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      Carry physical passport at checkout · Est. haul weight{' '}
                      <span className="font-mono-data text-[var(--text-secondary)]">
                        +{formatWeightKg(summary.totalWeightG)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                    <label
                      htmlFor="taxfree-payment-method"
                      className="sr-only"
                    >
                      Payment method for haul
                    </label>
                    <select
                      id="taxfree-payment-method"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as ExpenseItem['paymentMethod'])
                      }
                      className="input-field !bg-[var(--bg-surface)] w-full sm:!w-auto !text-xs cursor-pointer"
                    >
                      <option value="Card">Paid with Card</option>
                      <option value="GCash / GoTyme">Paid with GCash / GoTyme</option>
                      <option value="Cash">Paid with Cash</option>
                      <option value="ICOCA">Paid with ICOCA</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="min-h-[44px] inline-flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={addToReturnSuitcase}
                      onChange={(e) => setAddToReturnSuitcase(e.target.checked)}
                      className="w-4 h-4 accent-[var(--ink-solid-bg)] rounded shrink-0"
                    />
                    <Luggage
                      className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                      strokeWidth={1.9}
                    />
                    <span className="tabular-nums">
                      Also add +{formatWeightKg(summary.totalWeightG)} to Return Suitcase
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleFinishHaul}
                    className="btn-primary !text-xs !px-5 shrink-0"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.2} />
                    <span>Finish Haul</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            !confirmation && (
              <p className="text-xs text-[var(--text-muted)]">
                Add items as you shop at Don Quijote, Uniqlo, or drugstores to see when your store basket reaches ¥5,500.
              </p>
            )
          )}
        </div>
      )}
    </section>
  );
}
