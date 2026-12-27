'use client';

import { FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  RotateCcw,
  ScanLine,
  ShoppingBag,
  X,
} from 'lucide-react';
import { formatCurrencyAmount, getCountryById } from '@/lib/countries';
import {
  buildWebSmartMarketList,
  summarizeBudgetMarketList,
  type WebMergedMarketItem,
} from '@/lib/smartMarketList';
import type { MealItem, PriceConfidence, UserItemPriceRecord } from '@/lib/types';

interface BudgetShoppingDockProps {
  countryId: string;
  budgetLocal: number;
  pickedMeals: MealItem[];
  pantryNames: string[];
  userItemPrices: UserItemPriceRecord[];
  onSaveItemPrice: (record: UserItemPriceRecord) => Promise<{ ok: boolean; error?: string }>;
  onResetItemPrice: (filter: {
    itemKey: string;
    unit: string;
    country: string;
    currencyCode: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRemoveMeal: (mealId: string) => void;
  onEditBudget: () => void;
  onScanShoppedFood: () => void;
  asDrawerContent?: boolean;
}

function confidenceBadgeText(c: PriceConfidence): string {
  if (c === 'saved') return 'saved';
  if (c === 'rough_conversion') return 'rough conversion';
  return 'estimate';
}

export function BudgetShoppingDock({
  countryId,
  budgetLocal,
  pickedMeals,
  pantryNames,
  userItemPrices,
  onSaveItemPrice,
  onResetItemPrice,
  onRemoveMeal,
  onEditBudget,
  onScanShoppedFood,
  asDrawerContent = false,
}: BudgetShoppingDockProps) {
  const country = useMemo(() => getCountryById(countryId), [countryId]);
  const [expanded, setExpanded] = useState(asDrawerContent);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);

  // Inline tap-to-edit price state
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftPriceStr, setDraftPriceStr] = useState<string>('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string>('');

  const marketItems = useMemo(
    () =>
      buildWebSmartMarketList(
        pickedMeals.map((m) => ({
          title: m.title,
          ingredients: m.ingredients,
          estCostUsd: m.estCostUsd,
        })),
        pantryNames,
        country.id,
        userItemPrices
      ),
    [pickedMeals, pantryNames, country.id, userItemPrices]
  );

  // Live instant total updates AS the user types a new price in an open row editor!
  const effectiveItems = useMemo(() => {
    if (!editingKey) return marketItems;
    const draftNum = Number(draftPriceStr);
    if (!Number.isFinite(draftNum) || draftNum <= 0) return marketItems;
    return marketItems.map((item) =>
      item.key === editingKey
        ? {
            ...item,
            estCostLocal: country.usdRate >= 10 ? Math.round(draftNum) : Number(draftNum.toFixed(2)),
          }
        : item
    );
  }, [marketItems, editingKey, draftPriceStr, country.usdRate]);

  const summary = useMemo(
    () => summarizeBudgetMarketList(effectiveItems, budgetLocal),
    [effectiveItems, budgetLocal]
  );

  const progressPct =
    budgetLocal > 0
      ? Math.min(100, Math.round((summary.totalEstimatedLocal / budgetLocal) * 100))
      : 0;

  function toggleChecked(key: string) {
    setCheckedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function startEditingItem(item: WebMergedMarketItem) {
    setPriceError('');
    setEditingKey(item.key);
    setDraftPriceStr(String(item.estCostLocal));
  }

  async function commitPriceEdit(e: FormEvent | null, item: WebMergedMarketItem) {
    if (e) e.preventDefault();
    if (savingKey) return;
    setPriceError('');

    const parsedLineTotal = Number(draftPriceStr.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsedLineTotal) || parsedLineTotal <= 0) {
      setPriceError(`Enter a valid price greater than 0 in ${country.currencyCode}.`);
      return;
    }

    const safeQty = Math.max(0.25, item.unitQty || 1);
    const rawUnitPrice = parsedLineTotal / safeQty;
    const unitPrice =
      country.usdRate >= 10
        ? Number(rawUnitPrice.toFixed(2))
        : Number(rawUnitPrice.toFixed(4));

    setSavingKey(item.key);
    try {
      const res = await onSaveItemPrice({
        itemKey: item.itemKey,
        itemName: item.name,
        unit: item.unit,
        country: country.id,
        currencyCode: country.currencyCode,
        unitPrice,
      });
      if (!res.ok) {
        setPriceError(res.error || 'Could not save that price. Please try again.');
        return;
      }
      setEditingKey(null);
    } finally {
      setSavingKey(null);
    }
  }

  async function handleResetItem(item: WebMergedMarketItem) {
    if (savingKey) return;
    setPriceError('');
    setSavingKey(item.key);
    try {
      const res = await onResetItemPrice({
        itemKey: item.itemKey,
        unit: item.unit,
        country: country.id,
        currencyCode: country.currencyCode,
      });
      if (!res.ok) {
        setPriceError(res.error || 'Could not reset that price right now.');
        return;
      }
      setEditingKey(null);
    } finally {
      setSavingKey(null);
    }
  }

  const totalTypePrefix = summary.hasRoughConversions
    ? 'Rough conv.'
    : summary.hasUnconfirmedEstimates
    ? 'Est.'
    : 'Total';

  const showListBody = asDrawerContent || expanded;

  return (
    <div
      style={
        asDrawerContent
          ? {
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              color: '#F8F5EF',
            }
          : {
              flexShrink: 0,
              width: '100%',
              background: '#141812',
              borderTop: '1px solid rgba(255, 252, 247, 0.14)',
              color: '#F8F5EF',
              zIndex: 36,
            }
      }
    >
      <div
        style={
          asDrawerContent
            ? {
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }
            : {
                maxWidth: 540,
                margin: '0 auto',
                padding: '10px 14px calc(env(safe-area-inset-bottom, 0px) + 10px)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }
        }
      >
        {/* Clean Single-Row Summary Bar (hidden toggle button when already inside drawer) */}
        {!asDrawerContent && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              background: 'transparent',
              color: '#F8F5EF',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  background: 'rgba(88, 103, 58, 0.28)',
                  border: '1px solid rgba(217, 229, 195, 0.25)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ShoppingBag size={15} color="#D9E5C3" />
              </span>
              <div
                style={{
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 7,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                <strong
                  style={{
                    fontSize: 13.5,
                    color: summary.isOverBudget ? '#FCA5A5' : '#F8F5EF',
                  }}
                >
                  {formatCurrencyAmount(summary.totalEstimatedLocal, country.id)} /{' '}
                  {formatCurrencyAmount(budgetLocal, country.id)}
                </strong>
                <span style={{ fontSize: 12, color: 'rgba(248, 245, 239, 0.64)' }}>
                  {pickedMeals.length === 0
                    ? '0 items'
                    : `${summary.toBuyItems.length} item${summary.toBuyItems.length === 1 ? '' : 's'}`}
                </span>
              </div>
            </div>

            <span
              style={{
                height: 30,
                padding: '0 11px',
                borderRadius: 15,
                border: '1px solid rgba(255, 252, 247, 0.16)',
                background: 'rgba(255, 252, 247, 0.08)',
                color: '#F8F5EF',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                flexShrink: 0,
              }}
            >
              <span>{expanded ? 'Hide' : 'List'}</span>
              {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </span>
          </button>
        </div>
        )}

        {/* Budget Meter Bar */}
        <div
          style={{
            height: 4,
            borderRadius: 2,
            background: 'rgba(255, 252, 247, 0.1)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              background: summary.isOverBudget ? '#DC2626' : '#8BA45B',
              transition: 'width 0.2s ease',
            }}
          />
        </div>

        {/* Expanded Shopping List — calm dark frosted panel matching feed sheets */}
        {showListBody && (
          <div
            style={{
              borderTop: asDrawerContent ? 'none' : '1px solid rgba(255, 252, 247, 0.1)',
              padding: asDrawerContent ? '4px 0 0' : '12px 2px 4px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              maxHeight: asDrawerContent ? 'none' : '46dvh',
              overflowY: asDrawerContent ? 'visible' : 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(248, 245, 239, 0.66)' }}>
                {country.currencyCode} · Tap price to edit
              </span>
              <button
                type="button"
                onClick={onEditBudget}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#D9E5C3',
                  padding: 0,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Edit budget
              </button>
            </div>

            {pickedMeals.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {pickedMeals.map((m) => (
                  <span
                    key={m.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 9px',
                      borderRadius: 999,
                      background: 'rgba(88, 103, 58, 0.28)',
                      border: '1px solid rgba(217, 229, 195, 0.24)',
                      color: '#EEF5E3',
                      fontSize: 11.5,
                      fontWeight: 600,
                    }}
                  >
                    <span>{m.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${m.title}`}
                      onClick={() => onRemoveMeal(m.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#D9E5C3',
                        padding: 0,
                        display: 'inline-flex',
                        cursor: 'pointer',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {priceError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 7,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'rgba(185, 28, 28, 0.22)',
                  border: '1px solid rgba(248, 113, 113, 0.4)',
                  color: '#FECACA',
                  fontSize: 12,
                }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{priceError}</span>
              </div>
            )}

            {summary.toBuyItems.length === 0 ? (
              <div
                style={{
                  padding: '10px 4px',
                  fontSize: 12.5,
                  color: 'rgba(248, 245, 239, 0.62)',
                }}
              >
                Tap <strong>+ List</strong> on any meal above to build your list.
              </div>
            ) : (
              <div style={{ borderTop: '1px solid rgba(255, 252, 247, 0.08)' }}>
                {summary.toBuyItems.map((item) => {
                  const checked = checkedKeys.includes(item.key);
                  const isEditing = editingKey === item.key;
                  const isSaving = savingKey === item.key;
                  const draftNum = Number(draftPriceStr);
                  const previewPerUnit =
                    isEditing && Number.isFinite(draftNum) && draftNum > 0
                      ? draftNum / Math.max(0.25, item.unitQty || 1)
                      : item.unitPriceLocal;

                  return (
                    <div
                      key={item.key}
                      style={{
                        borderBottom: '1px solid rgba(255, 252, 247, 0.08)',
                        padding: '9px 0',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleChecked(item.key)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 9,
                            minWidth: 0,
                            flex: 1,
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <span
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 9,
                              border: checked
                                ? 'none'
                                : '1.5px solid rgba(255, 252, 247, 0.34)',
                              background: checked ? '#58673A' : 'transparent',
                              color: '#FFFFFF',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {checked && <Check size={11} />}
                          </span>
                          <span
                            style={{
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: checked ? 'rgba(248, 245, 239, 0.42)' : '#F8F5EF',
                              textDecoration: checked ? 'line-through' : 'none',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.name}{' '}
                            <span style={{ fontWeight: 400, color: 'rgba(248, 245, 239, 0.56)', fontSize: 12 }}>
                              {item.combinedAmount}
                            </span>
                          </span>
                        </button>

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditingItem(item)}
                            title="Tap to edit price"
                            style={{
                              border: 'none',
                              background:
                                item.priceConfidence === 'saved'
                                  ? 'rgba(88, 103, 58, 0.32)'
                                  : 'rgba(255, 252, 247, 0.08)',
                              color: '#F8F5EF',
                              borderRadius: 10,
                              padding: '4px 8px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                              {formatCurrencyAmount(item.estCostLocal, country.id)}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                color:
                                  item.priceConfidence === 'saved'
                                    ? '#D9E5C3'
                                    : item.priceConfidence === 'rough_conversion'
                                    ? '#F3D98B'
                                    : 'rgba(248, 245, 239, 0.56)',
                              }}
                            >
                              {confidenceBadgeText(item.priceConfidence)}
                            </span>
                            <Pencil size={10} color="rgba(248, 245, 239, 0.56)" />
                          </button>
                        )}
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={(e) => void commitPriceEdit(e, item)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 8,
                            paddingLeft: 27,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                height: 32,
                                borderRadius: 9,
                                border: '1px solid #D9E5C3',
                                background: 'rgba(255, 252, 247, 0.1)',
                                padding: '0 9px',
                                gap: 4,
                              }}
                            >
                              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#D9E5C3' }}>
                                {country.currencySymbol}
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0.01"
                                step="any"
                                autoFocus
                                value={draftPriceStr}
                                onChange={(e) => {
                                  setDraftPriceStr(e.target.value);
                                  setPriceError('');
                                }}
                                aria-label={`Price for ${item.name}`}
                                style={{
                                  width: 74,
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#F8F5EF',
                                  fontSize: 13,
                                  fontWeight: 700,
                                  outline: 'none',
                                }}
                              />
                            </div>

                            <span style={{ fontSize: 11, color: 'rgba(248, 245, 239, 0.6)' }}>
                              {item.unitQty} {item.unit} ({formatCurrencyAmount(previewPerUnit, country.id)}/{item.unit})
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            {item.priceConfidence === 'saved' && (
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleResetItem(item)}
                                title="Reset to default estimate"
                                style={{
                                  height: 30,
                                  padding: '0 9px',
                                  borderRadius: 15,
                                  border: '1px solid rgba(255, 252, 247, 0.18)',
                                  background: 'transparent',
                                  color: 'rgba(248, 245, 239, 0.72)',
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  cursor: 'pointer',
                                }}
                              >
                                <RotateCcw size={11} />
                                <span>Reset</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                setEditingKey(null);
                                setPriceError('');
                              }}
                              style={{
                                height: 30,
                                padding: '0 10px',
                                borderRadius: 15,
                                border: '1px solid rgba(255, 252, 247, 0.18)',
                                background: 'rgba(255, 252, 247, 0.06)',
                                color: '#F8F5EF',
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Cancel
                            </button>

                            <button
                              type="submit"
                              disabled={isSaving}
                              style={{
                                height: 30,
                                padding: '0 12px',
                                borderRadius: 15,
                                border: 'none',
                                background: '#58673A',
                                color: '#FFFFFF',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: isSaving ? 'wait' : 'pointer',
                              }}
                            >
                              {isSaving ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12.5,
                fontWeight: 700,
                color: '#F8F5EF',
              }}
            >
              <span>
                {totalTypePrefix}:{' '}
                {formatCurrencyAmount(summary.totalEstimatedLocal, country.id)} /{' '}
                {formatCurrencyAmount(budgetLocal, country.id)}
              </span>
              <span
                style={{
                  color: summary.isOverBudget ? '#FCA5A5' : '#D9E5C3',
                }}
              >
                {summary.isOverBudget
                  ? `${formatCurrencyAmount(Math.abs(summary.remainingLocal), country.id)} over`
                  : `${formatCurrencyAmount(summary.remainingLocal, country.id)} left`}
              </span>
            </div>

            <button
              type="button"
              onClick={onScanShoppedFood}
              style={{
                height: 40,
                borderRadius: 20,
                border: '1px solid rgba(217, 229, 195, 0.3)',
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <ScanLine size={14} />
              <span>Scan groceries</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
