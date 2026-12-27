'use client';

import { FormEvent, useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Trash2, X } from 'lucide-react';
import { resolveCanonicalItemKey } from '@/lib/marketPrices';
import type { PantryDeductionChange } from '@/lib/pantryDeduction';
import type { PantryItemRecord } from '@/lib/types';

interface EditableQuantityRow {
  rowId: string;
  name: string;
  quantity: string;
  category: string;
  spoilDays: number | null;
  beforeNote: string | null;
  wasUsedUp: boolean;
}

interface PantryQuantitySheetProps {
  dishTitle: string;
  pantryItems: PantryItemRecord[];
  deductions: PantryDeductionChange[];
  onClose: () => void;
  onSaved: (items: PantryItemRecord[]) => void;
}

function buildInitialRows(
  pantryItems: PantryItemRecord[],
  deductions: PantryDeductionChange[]
): EditableQuantityRow[] {
  const deductionByKey = new Map<string, PantryDeductionChange>();
  for (const d of deductions) {
    deductionByKey.set(d.itemKey, d);
  }

  const touchedRows: EditableQuantityRow[] = [];
  const otherRows: EditableQuantityRow[] = [];
  const seenKeys = new Set<string>();

  pantryItems.forEach((item, idx) => {
    const key = resolveCanonicalItemKey(item.name);
    seenKeys.add(key);
    const ded = deductionByKey.get(key);
    const row: EditableQuantityRow = {
      rowId: item.id || `pq_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      quantity: item.quantity || '1 portion',
      category: item.category || 'pantryStaples',
      spoilDays: typeof item.spoilDays === 'number' ? item.spoilDays : null,
      beforeNote: ded ? `was ${ded.beforeQty}` : null,
      wasUsedUp: false,
    };
    if (ded) touchedRows.push(row);
    else otherRows.push(row);
  });

  // Include items that dropped to 0 right at the top so the user can restore a remaining amount if needed
  deductions.forEach((ded, idx) => {
    if (ded.usedUp && !seenKeys.has(ded.itemKey)) {
      touchedRows.push({
        rowId: `used_${idx}_${ded.itemKey}`,
        name: ded.name,
        quantity: '0',
        category: ded.category || 'pantryStaples',
        spoilDays: typeof ded.spoilDays === 'number' ? ded.spoilDays : null,
        beforeNote: `was ${ded.beforeQty} · 0 removes item`,
        wasUsedUp: true,
      });
    }
  });

  return [...touchedRows, ...otherRows];
}

function isZeroQty(raw: string): boolean {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return true;
  if (trimmed === '0' || trimmed === 'none' || trimmed === 'empty') return true;
  return /^0(?:\.0+)?\s*[a-z]*$/.test(trimmed);
}

export function PantryQuantitySheet({
  dishTitle,
  pantryItems,
  deductions,
  onClose,
  onSaved,
}: PantryQuantitySheetProps) {
  const initialRows = useMemo(
    () => buildInitialRows(pantryItems, deductions),
    [pantryItems, deductions]
  );
  const [rows, setRows] = useState<EditableQuantityRow[]>(initialRows);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleUpdate(rowId: string, field: 'name' | 'quantity', val: string) {
    setError('');
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, [field]: val } : r)));
  }

  function handleDelete(rowId: string) {
    setError('');
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  }

  function handleAddRow(e: FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const cleanQty = newQty.trim() || '1 portion';
    setError('');

    setRows((prev) => {
      const idx = prev.findIndex((r) => r.name.trim().toLowerCase() === cleanName.toLowerCase());
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], name: cleanName, quantity: cleanQty, wasUsedUp: false };
        return next;
      }
      return [
        {
          rowId: `add_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: cleanName,
          quantity: cleanQty,
          category: 'pantryStaples',
          spoilDays: null,
          beforeNote: null,
          wasUsedUp: false,
        },
        ...prev,
      ];
    });
    setNewName('');
    setNewQty('');
  }

  async function handleSave() {
    if (saving) return;
    setError('');

    const pendingAdd: EditableQuantityRow[] = newName.trim()
      ? [
          {
            rowId: `pending_${Date.now()}`,
            name: newName.trim(),
            quantity: newQty.trim() || '1 portion',
            category: 'pantryStaples',
            spoilDays: null,
            beforeNote: null,
            wasUsedUp: false,
          },
        ]
      : [];

    const validItems: PantryItemRecord[] = [...rows, ...pendingAdd]
      .filter((r) => r.name.trim().length > 0 && !isZeroQty(r.quantity))
      .map((r) => ({
        name: r.name.trim(),
        quantity: r.quantity.trim() || '1 portion',
        category: r.category || 'pantryStaples',
        spoilDays: r.spoilDays,
      }));

    setSaving(true);
    try {
      const res = await fetch('/api/sync/pantry', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: validItems }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: PantryItemRecord[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || 'Could not save pantry quantities. Try again.');
        return;
      }
      onSaved(Array.isArray(json.items) ? json.items : validItems);
    } catch {
      setError('Network error while saving quantities. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(10, 12, 9, 0.68)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit pantry quantities"
        style={{
          width: '100%',
          maxWidth: 460,
          maxHeight: '86dvh',
          background: '#FAF7F2',
          color: '#242820',
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          padding: '18px 18px calc(env(safe-area-inset-bottom, 0px) + 20px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          boxShadow: '0 -18px 48px rgba(0, 0, 0, 0.5)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 22,
              lineHeight: 1.15,
              color: '#242820',
            }}
          >
            Edit quantities
          </h2>

          <button
            type="button"
            aria-label="Close quantity editor"
            onClick={onClose}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              border: '1px solid rgba(36, 40, 32, 0.12)',
              background: '#FFFFFF',
              color: '#242820',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            overflowY: 'auto',
            maxHeight: '44dvh',
            borderTop: '1px solid rgba(36, 40, 32, 0.1)',
            borderBottom: '1px solid rgba(36, 40, 32, 0.1)',
          }}
        >
          {rows.length === 0 ? (
            <div
              style={{
                padding: '20px 8px',
                textAlign: 'center',
                fontSize: 13.5,
                color: '#6E7368',
              }}
            >
              Your pantry list is empty. Add any ingredients you still have below.
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.rowId}
                style={{
                  padding: '9px 0',
                  borderBottom: '1px solid rgba(36, 40, 32, 0.07)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 118px 34px',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <input
                    type="text"
                    aria-label="Ingredient name"
                    value={row.name}
                    onChange={(e) => handleUpdate(row.rowId, 'name', e.target.value)}
                    style={{
                      height: 38,
                      borderRadius: 10,
                      border: '1px solid rgba(36, 40, 32, 0.14)',
                      background: '#FFFFFF',
                      color: '#242820',
                      padding: '0 11px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      outline: 'none',
                      minWidth: 0,
                    }}
                  />
                  <input
                    type="text"
                    aria-label={`Remaining quantity for ${row.name}`}
                    value={row.quantity}
                    onChange={(e) => handleUpdate(row.rowId, 'quantity', e.target.value)}
                    placeholder="0 (used up)"
                    style={{
                      height: 38,
                      borderRadius: 10,
                      border: row.beforeNote
                        ? '1.5px solid rgba(88, 103, 58, 0.55)'
                        : '1px solid rgba(36, 40, 32, 0.14)',
                      background: '#FFFFFF',
                      color: isZeroQty(row.quantity) ? '#8B8F84' : '#3F492A',
                      padding: '0 10px',
                      fontSize: 13,
                      fontWeight: 700,
                      outline: 'none',
                      minWidth: 0,
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${row.name}`}
                    onClick={() => handleDelete(row.rowId)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      border: '1px solid rgba(36, 40, 32, 0.1)',
                      background: '#FFFFFF',
                      color: '#8C3B32',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {row.beforeNote && (
                  <span
                    style={{
                      fontSize: 11.5,
                      color: '#58673A',
                      fontWeight: 600,
                      paddingLeft: 4,
                    }}
                  >
                    {row.beforeNote}
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleAddRow}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 104px auto',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add item (e.g. Tomatoes)"
            style={{
              height: 40,
              borderRadius: 12,
              border: '1px solid rgba(36, 40, 32, 0.16)',
              background: '#FFFFFF',
              color: '#242820',
              padding: '0 12px',
              fontSize: 13.5,
              outline: 'none',
              minWidth: 0,
            }}
          />
          <input
            type="text"
            value={newQty}
            onChange={(e) => setNewQty(e.target.value)}
            placeholder="Qty (3 pcs)"
            style={{
              height: 40,
              borderRadius: 12,
              border: '1px solid rgba(36, 40, 32, 0.16)',
              background: '#FFFFFF',
              color: '#242820',
              padding: '0 10px',
              fontSize: 13,
              outline: 'none',
              minWidth: 0,
            }}
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            style={{
              height: 40,
              padding: '0 12px',
              borderRadius: 12,
              border: '1px solid rgba(88, 103, 58, 0.3)',
              background: newName.trim() ? 'rgba(88, 103, 58, 0.12)' : 'rgba(36, 40, 32, 0.05)',
              color: newName.trim() ? '#3D4827' : '#8B8F84',
              fontSize: 13,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: newName.trim() ? 'pointer' : 'default',
            }}
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        </form>

        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 12,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#991B1B',
              fontSize: 12.5,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          style={{
            height: 48,
            borderRadius: 24,
            border: 'none',
            background: '#58673A',
            color: '#FFFFFF',
            fontSize: 15,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
            cursor: saving ? 'wait' : 'pointer',
            opacity: saving ? 0.75 : 1,
          }}
        >
          <Check size={17} />
          <span>{saving ? 'Saving...' : 'Save quantities'}</span>
        </button>
      </div>
    </div>
  );
}
