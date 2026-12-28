'use client';

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Images,
  Package,
  Plus,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import { getCountryById, SUPPORTED_COUNTRIES } from '@/lib/countries';
import type { GoalId, PantryItemRecord, VisionScanResult } from '@/lib/types';
import { MamaMascot } from './MamaMascot';
import { trackFunnelEvent } from '@/lib/analytics';

interface EditableRow {
  rowId: string;
  name: string;
  quantity: string;
  category: string;
  spoilDays: number | null;
}

interface CameraHomeScreenProps {
  goal: GoalId;
  countryId: string;
  weeklyBudget: number;
  activeBudgetLocal: number | null;
  pantryItems: PantryItemRecord[];
  scansUsed: number;
  freeScanLimit: number;
  isPro: boolean;
  canDismissToFeed?: boolean;
  onDismissToFeed?: () => void;
  onScanCountChange: (scansUsed: number) => void;
  onPantryConfirmed: (items: PantryItemRecord[]) => void;
  onBudgetConfirmed: (budgetLocal: number) => Promise<boolean>;
  onCountryChange: (countryId: string) => void;
  onRequestSignup: () => void;
  onRequestUpgrade?: () => void;
}

interface CompressedFrame {
  dataUrl: string;
  tooDark: boolean;
  tooBlank: boolean;
}

async function inspectAndCompressFrame(
  source: HTMLVideoElement | HTMLImageElement
): Promise<CompressedFrame> {
  const canvas = document.createElement('canvas');
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(srcW || 1024, srcH || 1024));
  canvas.width = Math.max(16, Math.round((srcW || 640) * scale));
  canvas.height = Math.max(16, Math.round((srcH || 480) * scale));
  const ctx = canvas.getContext('2d');

  let tooDark = false;
  let tooBlank = false;

  if (ctx) {
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    try {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      let sumSq = 0;
      let samples = 0;
      for (let i = 0; i < data.length; i += 64) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        sum += lum;
        sumSq += lum * lum;
        samples += 1;
      }
      if (samples > 0) {
        const mean = sum / samples;
        const variance = Math.max(0, sumSq / samples - mean * mean);
        const stdDev = Math.sqrt(variance);
        if (mean < 8) tooDark = true;
        else if (mean > 252 || stdDev < 3.5) tooBlank = true;
      }
    } catch {
      // ignore canvas readback errors
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.78),
    tooDark,
    tooBlank,
  };
}

function toEditableRows(items: PantryItemRecord[]): EditableRow[] {
  return items.map((item, idx) => ({
    rowId: item.id || `row_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    quantity: item.quantity || '1 portion',
    category: item.category || 'pantryStaples',
    spoilDays: typeof item.spoilDays === 'number' ? item.spoilDays : null,
  }));
}

export function CameraHomeScreen({
  goal,
  countryId,
  weeklyBudget,
  activeBudgetLocal,
  pantryItems,
  scansUsed,
  freeScanLimit,
  isPro,
  canDismissToFeed = false,
  onDismissToFeed,
  onScanCountChange,
  onPantryConfirmed,
  onBudgetConfirmed,
  onCountryChange,
  onRequestSignup,
  onRequestUpgrade,
}: CameraHomeScreenProps) {
  const country = useMemo(() => getCountryById(countryId), [countryId]);
  const scansRemaining = isPro ? 999 : Math.max(0, freeScanLimit - scansUsed);
  const outOfFreeScans = !isPro && scansRemaining <= 0;

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [scanError, setScanError] = useState('');
  const [limitHit, setLimitHit] = useState(false);

  // Editable Pantry drawer state
  const [pantrySheetOpen, setPantrySheetOpen] = useState(false);
  const [openedFromScan, setOpenedFromScan] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('');
  const [savingPantry, setSavingPantry] = useState(false);
  const [saveError, setSaveError] = useState('');

  // "I have no food, I have a budget" sheet state
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetError, setBudgetError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Boot live camera immediately on open (zero signup friction)
  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraUnavailable(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraActive(true);
        setCameraUnavailable(false);
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        });
      } catch {
        if (!cancelled) {
          setCameraUnavailable(true);
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Ensure live stream stays bound to <video> across any preview state transitions
  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, previewUrl]);

  function openExistingPantryEditor() {
    setRows(toEditableRows(pantryItems));
    setOpenedFromScan(false);
    setScanNote('');
    setSaveError('');
    setPantrySheetOpen(true);
  }

  async function executeScanImage(dataUrl: string) {
    setAnalyzing(true);
    setScanError('');
    setLimitHit(false);

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          goal,
          scanTarget: 'ingredients',
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        result?: VisionScanResult;
        error?: string;
        code?: string;
        limitReached?: boolean;
        ipCapReached?: boolean;
        dailyCapReached?: boolean;
        scansUsed?: number;
      };

      if (typeof json.scansUsed === 'number') {
        onScanCountChange(json.scansUsed);
      }

      if (res.status === 429) {
        setPreviewUrl('');
        if (json.code === 'DAILY_CAP_REACHED' || json.dailyCapReached) {
          setLimitHit(false);
          setScanError(
            json.error ||
              "Today's scan capacity is full. You can still edit your pantry manually — scanning resets tomorrow."
          );
          return;
        }
        if (json.code === 'IP_DAILY_CAP_REACHED' || json.ipCapReached) {
          setLimitHit(false);
          setScanError(
            json.error ||
              'Too many scans from this network today. You can still edit your pantry manually or try again tomorrow.'
          );
          return;
        }
        if (json.limitReached || json.code === 'SCAN_LIMIT_REACHED') {
          setLimitHit(true);
          setScanError(
            json.error ||
              `You've used your ${freeScanLimit} free scans. Sign up to unlock more scans, or edit your pantry manually.`
          );
          return;
        }
        setScanError(json.error || 'Too many scan attempts. Please wait a moment and try again.');
        return;
      }

      if (!res.ok || !json.result) {
        setPreviewUrl('');
        setScanError(
          json.error ||
            'Could not read ingredients from that photo. Move closer in good light and try again.'
        );
        return;
      }

      const incoming: PantryItemRecord[] =
        Array.isArray(json.result.pantryItems) && json.result.pantryItems.length > 0
          ? json.result.pantryItems
          : (json.result.detectedItems || []).map((name) => ({
              name,
              quantity: '1 portion',
              category: 'pantryStaples',
            }));

      // Merge newly scanned items at the top with any already-saved pantry items
      const mergedMap = new Map<string, PantryItemRecord>();
      for (const item of incoming) {
        if (!item?.name?.trim()) continue;
        mergedMap.set(item.name.trim().toLowerCase(), {
          ...item,
          name: item.name.trim(),
          quantity: item.quantity?.trim() || '1 portion',
        });
      }
      for (const existing of pantryItems) {
        const key = existing.name.trim().toLowerCase();
        if (!mergedMap.has(key)) {
          mergedMap.set(key, existing);
        }
      }

      setRows(toEditableRows(Array.from(mergedMap.values())));
      setPreviewUrl('');
      setOpenedFromScan(true);
      setScanNote(
        json.result.mamaVerdict ||
          `Spotted ${incoming.length} ingredient${incoming.length === 1 ? '' : 's'}.`
      );
      setSaveError('');
      setPantrySheetOpen(true);
    } catch {
      setPreviewUrl('');
      setScanError('Network error during scan. Check your connection and try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleBigScanClick() {
    if (analyzing) return;
    setScanError('');
    if (outOfFreeScans) {
      setLimitHit(true);
      setScanError(
        `You've used all ${freeScanLimit} free scans. Create a free account or upgrade to keep scanning — or edit your pantry manually.`
      );
      return;
    }
    setLimitHit(false);
    trackFunnelEvent('scan_started');

    if (cameraActive && cameraReady && videoRef.current && !previewUrl) {
      const vid = videoRef.current;
      if (vid.videoWidth >= 8 && vid.videoHeight >= 8) {
        const frame = await inspectAndCompressFrame(vid);
        setPreviewUrl(frame.dataUrl);
        if (frame.tooDark) {
          setPreviewUrl('');
          setScanError('Too dark to see any ingredients — turn on a light and scan again.');
          return;
        }
        if (frame.tooBlank) {
          setPreviewUrl('');
          setScanError('No clear food detail in view — point straight at your fridge or counter.');
          return;
        }
        await executeScanImage(frame.dataUrl);
        return;
      }
    }

    fileInputRef.current?.click();
  }

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');
    setLimitHit(false);

    const reader = new FileReader();
    reader.onerror = () => {
      setScanError('Could not read that image file. Try another photo.');
    };
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        setScanError('Could not read that image file. Try another photo.');
        return;
      }
      const img = new window.Image();
      img.onerror = () => {
        setScanError('Unsupported image format. Please pick a JPEG, PNG, or WebP photo.');
      };
      img.onload = async () => {
        const frame = await inspectAndCompressFrame(img);
        setPreviewUrl(frame.dataUrl);
        if (frame.tooDark) {
          setPreviewUrl('');
          setScanError('That photo is pitch dark — pick or snap a well-lit kitchen photo.');
          return;
        }
        if (frame.tooBlank) {
          setPreviewUrl('');
          setScanError('No clear ingredients visible in that photo — try a clearer shot.');
          return;
        }
        await executeScanImage(frame.dataUrl);
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  }

  function handleAddRow(e: FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const cleanQty = newQty.trim() || '1 portion';
    setSaveError('');

    setRows((prev) => {
      const existingIdx = prev.findIndex(
        (r) => r.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], name: cleanName, quantity: cleanQty };
        return copy;
      }
      return [
        ...prev,
        {
          rowId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: cleanName,
          quantity: cleanQty,
          category: 'pantryStaples',
          spoilDays: null,
        },
      ];
    });
    setNewName('');
    setNewQty('');
  }

  function handleUpdateRow(rowId: string, field: 'name' | 'quantity', value: string) {
    setSaveError('');
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r))
    );
  }

  function handleDeleteRow(rowId: string) {
    setSaveError('');
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  }

  async function handleConfirmAndOpenFeed() {
    if (savingPantry) return;
    setSaveError('');

    const pendingExtra: EditableRow[] = newName.trim()
      ? [
          {
            rowId: `pending_${Date.now()}`,
            name: newName.trim(),
            quantity: newQty.trim() || '1 portion',
            category: 'pantryStaples',
            spoilDays: null,
          },
        ]
      : [];

    const combined = [...rows, ...pendingExtra];
    const validRecords: PantryItemRecord[] = combined
      .map((r) => ({
        name: r.name.trim(),
        quantity: r.quantity.trim() || '1 portion',
        category: r.category || 'pantryStaples',
        spoilDays: r.spoilDays,
      }))
      .filter((r) => r.name.length > 0);

    if (validRecords.length === 0) {
      setSaveError('Add at least one ingredient so Mama can build your meal feed.');
      return;
    }

    setSavingPantry(true);
    try {
      const res = await fetch('/api/sync/pantry', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: validRecords }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: PantryItemRecord[];
        error?: string;
      };

      if (!res.ok || !json.success) {
        setSaveError(
          json.error || 'Could not save your pantry. Check your connection and try again.'
        );
        return;
      }

      const savedList = Array.isArray(json.items) ? json.items : validRecords;
      if (newName.trim()) {
        setNewName('');
        setNewQty('');
      }
      setPantrySheetOpen(false);
      // Go straight to the video feed built from this confirmed pantry (no random pick screen)
      onPantryConfirmed(savedList);
    } catch {
      setSaveError('Network error while saving your pantry. Your edits are still here — try again.');
    } finally {
      setSavingPantry(false);
    }
  }

  const budgetPresets = useMemo(() => {
    const baseMeal = Math.max(1, Math.round(country.defaultWeeklyBudget / 9));
    const roundClean = (n: number) => {
      if (n >= 1000) return Math.round(n / 500) * 500;
      if (n >= 100) return Math.round(n / 50) * 50;
      return Math.max(3, Math.round(n));
    };
    return [roundClean(baseMeal * 0.7), roundClean(baseMeal * 1.1), roundClean(baseMeal * 2.0)];
  }, [country.defaultWeeklyBudget]);

  function handleCountryPick(nextId: string) {
    if (nextId === country.id) return;
    onCountryChange(nextId);
    setBudgetError('');
    const next = getCountryById(nextId);
    const base = Math.max(1, Math.round(next.defaultWeeklyBudget / 9));
    const rounded =
      base >= 1000 ? Math.round(base / 500) * 500 : base >= 100 ? Math.round(base / 50) * 50 : Math.max(3, base);
    setBudgetInput(String(rounded));
  }

  async function handleBudgetSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingBudget) return;
    setBudgetError('');

    const parsed = Number(budgetInput.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setBudgetError(`Enter a valid budget in ${country.currencyCode} (${country.currencySymbol}).`);
      return;
    }

    setSavingBudget(true);
    try {
      const ok = await onBudgetConfirmed(parsed);
      if (!ok) {
        setBudgetError('Could not load budget feed right now. Check your connection and try again.');
        return;
      }
      setBudgetSheetOpen(false);
    } catch {
      setBudgetError('Could not load budget feed right now. Please try again.');
    } finally {
      setSavingBudget(false);
    }
  }

  const cornerBase: React.CSSProperties = {
    position: 'absolute',
    width: 32,
    height: 32,
    borderColor: 'rgba(217, 229, 195, 0.85)',
    borderStyle: 'solid',
    borderWidth: 0,
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: '#0C0F0B',
        color: '#F8F5EF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <style>{`
        @keyframes mamaHomeScanLine {
          0%, 100% { top: 8%; opacity: 0.72; }
          50% { top: 88%; opacity: 1; }
        }
      `}</style>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleFilePicked}
      />

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 460,
          height: '100dvh',
          maxHeight: 920,
          overflow: 'hidden',
          background: '#11150F',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxShadow: '0 0 80px rgba(0, 0, 0, 0.65)',
        }}
      >
        {/* 1. LIVE CAMERA OR PREVIEW LAYER (Keep <video> mounted so stream never detaches after a scan) */}
        {cameraActive ? (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            onLoadedData={() => setCameraReady(true)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        ) : !previewUrl ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 38%, rgba(88, 103, 58, 0.2), #0F120D 72%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 36px 96px',
              textAlign: 'center',
              gap: 10,
            }}
          >
            <MamaMascot size={74} pose={analyzing ? 'thinking' : 'idle'} />
            <strong
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                fontWeight: 600,
                color: '#F8F5EF',
              }}
            >
              {cameraUnavailable ? 'Scan your kitchen' : 'Opening camera...'}
            </strong>
          </div>
        ) : null}

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Kitchen capture"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}

        <div
          style={{
            position: 'absolute',
            inset: '0 0 auto 0',
            height: 104,
            background: 'linear-gradient(180deg, rgba(10,12,9,0.72) 0%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 'auto 0 0 0',
            height: 260,
            background:
              'linear-gradient(180deg, transparent 0%, rgba(10,12,9,0.82) 45%, rgba(10,12,9,0.96) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* 2. QUIET TOP BAR */}
        <header
          style={{
            position: 'relative',
            zIndex: 15,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'calc(env(safe-area-inset-top, 0px) + 14px) 16px 0',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 20,
                fontWeight: 700,
                color: '#F8F5EF',
                letterSpacing: '-0.01em',
              }}
            >
              Mama Dish
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            {pantryItems.length > 0 && (
            <button
              type="button"
              onClick={openExistingPantryEditor}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 18,
                border: '1px solid rgba(255,252,247,0.18)',
                background: 'rgba(16, 20, 14, 0.68)',
                backdropFilter: 'blur(8px)',
                color: '#F8F5EF',
                fontSize: 12.5,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <Package size={14} color="#D9E5C3" />
              <span>Pantry ({pantryItems.length})</span>
            </button>
            )}

            {canDismissToFeed && onDismissToFeed && (
              <button
                type="button"
                aria-label="Back to feed"
                onClick={onDismissToFeed}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  border: '1px solid rgba(255,252,247,0.18)',
                  background: 'rgba(16, 20, 14, 0.68)',
                  color: '#F8F5EF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </header>

        {/* 3. CENTER VIEWFINDER BRACKETS */}
        <div
          style={{
            position: 'relative',
            zIndex: 10,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            padding: '0 28px',
          }}
        >
          <div style={{ position: 'relative', width: 244, height: 244 }}>
            <span
              style={{
                ...cornerBase,
                top: 0,
                left: 0,
                borderTopWidth: 2.5,
                borderLeftWidth: 2.5,
                borderTopLeftRadius: 20,
              }}
            />
            <span
              style={{
                ...cornerBase,
                top: 0,
                right: 0,
                borderTopWidth: 2.5,
                borderRightWidth: 2.5,
                borderTopRightRadius: 20,
              }}
            />
            <span
              style={{
                ...cornerBase,
                bottom: 0,
                left: 0,
                borderBottomWidth: 2.5,
                borderLeftWidth: 2.5,
                borderBottomLeftRadius: 20,
              }}
            />
            <span
              style={{
                ...cornerBase,
                bottom: 0,
                right: 0,
                borderBottomWidth: 2.5,
                borderRightWidth: 2.5,
                borderBottomRightRadius: 20,
              }}
            />

            {analyzing && (
              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  right: 12,
                  height: 2.5,
                  borderRadius: 2,
                  background: '#D9E5C3',
                  boxShadow: '0 0 14px #D9E5C3, 0 0 28px #58673A',
                  animation: 'mamaHomeScanLine 1.45s ease-in-out infinite',
                }}
              />
            )}
          </div>

          {analyzing && (
            <span
              style={{
                marginTop: 14,
                padding: '5px 12px',
                borderRadius: 999,
                background: 'rgba(12, 15, 11, 0.68)',
                color: 'rgba(248, 245, 239, 0.92)',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              Scanning...
            </span>
          )}
        </div>

        {/* 4. BOTTOM ACTION DOCK: ONE BIG SCAN BUTTON + BUDGET OPTION (NO FRONT-SCREEN DICE) */}
        <div
          style={{
            position: 'relative',
            zIndex: 15,
            padding: '12px 20px calc(env(safe-area-inset-bottom, 0px) + 22px)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {(scanError || outOfFreeScans) && (
            <div
              role="alert"
              style={{
                background: 'rgba(34, 14, 14, 0.92)',
                border: '1px solid rgba(248, 113, 113, 0.5)',
                borderRadius: 16,
                padding: '11px 13px',
                color: '#FEE2E2',
                fontSize: 13,
                lineHeight: 1.45,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertTriangle size={16} color="#FCA5A5" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {scanError ||
                    `You've used all ${freeScanLimit} free scans. Create a free account or upgrade to keep scanning — or edit your pantry manually.`}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingLeft: 24 }}>
                {(limitHit || outOfFreeScans) && (
                  <button
                    type="button"
                    onClick={onRequestSignup}
                    style={{
                      height: 32,
                      padding: '0 12px',
                      borderRadius: 16,
                      border: 'none',
                      background: '#F8F5EF',
                      color: '#181B15',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Create free account
                  </button>
                )}
                {(limitHit || outOfFreeScans) && onRequestUpgrade && (
                  <button
                    type="button"
                    onClick={onRequestUpgrade}
                    style={{
                      height: 32,
                      padding: '0 12px',
                      borderRadius: 16,
                      border: '1px solid rgba(217, 229, 195, 0.55)',
                      background: '#58673A',
                      color: '#FFFFFF',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Upgrade
                  </button>
                )}
                <button
                  type="button"
                  onClick={openExistingPantryEditor}
                  style={{
                    height: 32,
                    padding: '0 12px',
                    borderRadius: 16,
                    border: '1px solid rgba(255,252,247,0.28)',
                    background: 'transparent',
                    color: '#F8F5EF',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Edit pantry manually
                </button>
              </div>
            </div>
          )}

          {/* Quiet free-scan count indicator */}
          {!isPro && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span
                data-testid="scan-quota-pill"
                style={{
                  padding: '4px 11px',
                  borderRadius: 999,
                  background: outOfFreeScans
                    ? 'rgba(127, 29, 29, 0.68)'
                    : 'rgba(16, 20, 14, 0.68)',
                  border: outOfFreeScans
                    ? '1px solid rgba(248, 113, 113, 0.45)'
                    : '1px solid rgba(255, 252, 247, 0.16)',
                  color: outOfFreeScans ? '#FECACA' : 'rgba(248, 245, 239, 0.86)',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {outOfFreeScans
                  ? `0 of ${freeScanLimit} free scans left`
                  : `${scansRemaining} of ${freeScanLimit} free scan${scansRemaining === 1 ? '' : 's'} left`}
              </span>
            </div>
          )}

          {/* ONE BIG SCAN BUTTON (+ small gallery icon) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            aria-label="Choose a photo instead"
            disabled={analyzing || outOfFreeScans}
            onClick={() => fileInputRef.current?.click()}
            style={{
              width: 46,
              height: 46,
              flexShrink: 0,
              borderRadius: 23,
              border: '1px solid rgba(255,252,247,0.2)',
              background: 'rgba(255,252,247,0.08)',
              color: '#F8F5EF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: outOfFreeScans ? 'not-allowed' : 'pointer',
              opacity: outOfFreeScans ? 0.45 : 1,
            }}
          >
            <Images size={18} />
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => void handleBigScanClick()}
            style={{
              flex: 1,
              height: 58,
              borderRadius: 29,
              border: '1.5px solid rgba(255, 252, 247, 0.22)',
              background: outOfFreeScans ? 'rgba(60, 64, 54, 0.85)' : '#58673A',
              color: '#FFFFFF',
              fontSize: 17,
              fontWeight: 800,
              letterSpacing: '0.01em',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              cursor: analyzing ? 'wait' : 'pointer',
              boxShadow: '0 14px 34px rgba(0, 0, 0, 0.45)',
              opacity: analyzing ? 0.72 : 1,
            }}
          >
            <ScanLine size={21} />
            <span>
              {analyzing
                ? 'Scanning...'
                : outOfFreeScans
                ? 'Free scans used'
                : 'Scan'}
            </span>
          </button>
          </div>

          {/* SECONDARY OPTIONS UNDER SCAN */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setBudgetError('');
                setBudgetInput(
                  String(activeBudgetLocal && activeBudgetLocal > 0 ? activeBudgetLocal : budgetPresets[1] || '')
                );
                setBudgetSheetOpen(true);
              }}
              style={{
                height: 32,
                padding: '0 8px',
                border: 'none',
                background: 'transparent',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
                color: 'rgba(248, 245, 239, 0.85)',
                fontSize: 13,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <span>I have no food, I have a budget</span>
            </button>

          </div>
        </div>

        {/* 5. EDITABLE PANTRY SHEET -> GOES STRAIGHT TO VIDEO FEED ON CONFIRMATION */}
        {pantrySheetOpen && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              background: 'rgba(10, 12, 9, 0.62)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
            }}
            onClick={() => setPantrySheetOpen(false)}
          >
            <div
              style={{
                background: '#FAF7F2',
                color: '#242820',
                borderTopLeftRadius: 26,
                borderTopRightRadius: 26,
                padding: '18px 18px calc(env(safe-area-inset-bottom, 0px) + 20px)',
                maxHeight: '86%',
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
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 22,
                      lineHeight: 1.15,
                      color: '#242820',
                    }}
                  >
                    {openedFromScan ? 'Confirm pantry' : 'Pantry'}
                  </h2>
                </div>

                <button
                  type="button"
                  aria-label="Close pantry"
                  onClick={() => setPantrySheetOpen(false)}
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
                      padding: '22px 8px',
                      textAlign: 'center',
                      fontSize: 13.5,
                      color: '#6E7368',
                    }}
                  >
                    No ingredients listed yet — add what you have below or scan your kitchen.
                  </div>
                ) : (
                  rows.map((row) => (
                    <div
                      key={row.rowId}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 118px 34px',
                        gap: 8,
                        alignItems: 'center',
                        padding: '9px 0',
                        borderBottom: '1px solid rgba(36, 40, 32, 0.07)',
                      }}
                    >
                      <input
                        type="text"
                        aria-label="Ingredient name"
                        value={row.name}
                        onChange={(e) => handleUpdateRow(row.rowId, 'name', e.target.value)}
                        placeholder="Ingredient"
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
                        aria-label={`Quantity for ${row.name || 'ingredient'}`}
                        value={row.quantity}
                        onChange={(e) => handleUpdateRow(row.rowId, 'quantity', e.target.value)}
                        placeholder="Quantity"
                        style={{
                          height: 38,
                          borderRadius: 10,
                          border: '1px solid rgba(36, 40, 32, 0.14)',
                          background: '#FFFFFF',
                          color: '#4E5738',
                          padding: '0 10px',
                          fontSize: 13,
                          fontWeight: 600,
                          outline: 'none',
                          minWidth: 0,
                        }}
                      />
                      <button
                        type="button"
                        aria-label={`Delete ${row.name || 'item'}`}
                        onClick={() => handleDeleteRow(row.rowId)}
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
                  placeholder="Add item (e.g. Rice, Onions)"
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
                  placeholder="Qty (2 cups)"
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
                    background: newName.trim() ? 'rgba(88, 103, 58, 0.12)' : 'rgba(36,40,32,0.05)',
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

              {saveError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    color: '#991B1B',
                    fontSize: 12.5,
                    lineHeight: 1.4,
                  }}
                >
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{saveError}</span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    setPantrySheetOpen(false);
                    setPreviewUrl('');
                  }}
                  style={{
                    height: 48,
                    padding: '0 16px',
                    borderRadius: 24,
                    border: '1px solid rgba(36, 40, 32, 0.16)',
                    background: '#FFFFFF',
                    color: '#242820',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Rescan
                </button>

                <button
                  type="button"
                  disabled={savingPantry}
                  onClick={() => void handleConfirmAndOpenFeed()}
                  style={{
                    flex: 1,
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
                    cursor: savingPantry ? 'wait' : 'pointer',
                    opacity: savingPantry ? 0.75 : 1,
                  }}
                >
                  <span>{savingPantry ? 'Building your feed...' : 'Save & See Meals'}</span>
                  {!savingPantry && <ArrowRight size={17} />}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 6. BUDGET ENTRY SHEET -> LOADS THE SAME VIDEO FEED FILTERED TO BUDGET */}
        {budgetSheetOpen && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              background: 'rgba(10, 12, 9, 0.62)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
            }}
            onClick={() => setBudgetSheetOpen(false)}
          >
            <form
              onSubmit={handleBudgetSubmit}
              style={{
                background: '#FAF7F2',
                color: '#242820',
                borderTopLeftRadius: 26,
                borderTopRightRadius: 26,
                padding: '18px 18px calc(env(safe-area-inset-bottom, 0px) + 22px)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                boxShadow: '0 -18px 48px rgba(0, 0, 0, 0.5)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 22,
                      color: '#242820',
                    }}
                  >
                    Budget
                  </h2>
                  <select
                    aria-label="Country"
                    value={country.id}
                    onChange={(e) => handleCountryPick(e.target.value)}
                    style={{
                      height: 30,
                      borderRadius: 10,
                      border: '1px solid rgba(36, 40, 32, 0.16)',
                      background: '#FFFFFF',
                      color: '#242820',
                      fontSize: 12.5,
                      fontWeight: 700,
                      padding: '0 8px',
                      maxWidth: 180,
                    }}
                  >
                    {SUPPORTED_COUNTRIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.currencyCode})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  aria-label="Close budget sheet"
                  onClick={() => setBudgetSheetOpen(false)}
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
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {budgetPresets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setBudgetInput(String(amt));
                      setBudgetError('');
                    }}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: 12,
                      border:
                        budgetInput === String(amt)
                          ? '1.5px solid #58673A'
                          : '1px solid rgba(36, 40, 32, 0.14)',
                      background:
                        budgetInput === String(amt) ? 'rgba(88, 103, 58, 0.12)' : '#FFFFFF',
                      color: '#242820',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {country.currencySymbol}
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  height: 46,
                  borderRadius: 14,
                  border: '1px solid rgba(36, 40, 32, 0.18)',
                  background: '#FFFFFF',
                  padding: '0 14px',
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 700, color: '#58673A' }}>
                  {country.currencySymbol}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  value={budgetInput}
                  onChange={(e) => {
                    setBudgetInput(e.target.value);
                    setBudgetError('');
                  }}
                  placeholder="Enter amount"
                  style={{
                    flex: 1,
                    border: 'none',
                    background: 'transparent',
                    color: '#242820',
                    fontSize: 15,
                    fontWeight: 600,
                    outline: 'none',
                  }}
                />
              </div>

              {budgetError && (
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
                  <span>{budgetError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingBudget}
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
                  cursor: savingBudget ? 'wait' : 'pointer',
                }}
              >
                <span>{savingBudget ? 'Loading...' : 'See Meals'}</span>
                {!savingBudget && <ArrowRight size={17} />}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
