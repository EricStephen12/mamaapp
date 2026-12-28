'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dumbbell,
  Images,
  Keyboard,
  PlayCircle,
  RefreshCw,
  ScanLine,
  X,
} from 'lucide-react';
import type {
  GoalId,
  PantryItemRecord,
  VisionScanResult,
  VisionScanTarget,
} from '@/lib/types';
import { MamaMascot } from './MamaMascot';

interface VisionScanModalProps {
  goal: GoalId;
  goalLabel: string;
  scansRemaining: number;
  isPro: boolean;
  onClose: () => void;
  onConsumedScan: (nextScansUsed?: number) => void;
  onLogScannedPlate: (result: VisionScanResult) => void;
  onApplyIngredients: (items: string[], pantryItems?: PantryItemRecord[]) => void;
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
      // ignore
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.78),
    tooDark,
    tooBlank,
  };
}

/**
 * Full-Bleed Edge-to-Edge Mama Vision Scanner —
 * 1-for-1 visual match of mobile MamaVisionScanModal.tsx:
 * - Zero ugly inset dashed box
 * - Full-bleed live camera stage with 4 crisp corner reticle brackets + sweeping laser beam
 * - Top frosted glass bar, bottom shutter ring + gallery + keypad dock
 * - Warm cream (#FAF7F2) slide-up result sheet with Goal Fit meter & Mama verdict
 */
export function VisionScanModal({
  goal,
  goalLabel,
  scansRemaining,
  isPro,
  onClose,
  onConsumedScan,
  onLogScannedPlate,
  onApplyIngredients,
}: VisionScanModalProps) {
  const [target, setTarget] = useState<VisionScanTarget>('plate');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [textHint, setTextHint] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<VisionScanResult | null>(null);
  const [editableItems, setEditableItems] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraReady(false);
  };

  // Auto-open live camera viewfinder just like the mobile app
  useEffect(() => {
    let cancelled = false;
    async function bootCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraDenied(true);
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
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        });
      } catch {
        if (!cancelled) setCameraDenied(true);
      }
    }
    void bootCamera();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, previewUrl]);

  async function runScan(dataUrl: string, hint: string) {
    setAnalyzing(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl || undefined,
          textHint: hint || undefined,
          goal,
          scanTarget: target,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        result?: VisionScanResult;
        error?: string;
        visionOffline?: boolean;
        limitReached?: boolean;
        ipCapReached?: boolean;
        dailyCapReached?: boolean;
        code?: string;
        scansUsed?: number;
      };
      if (typeof json.scansUsed === 'number') {
        onConsumedScan(json.scansUsed);
      }
      if (res.status === 429) {
        if (json.code === 'DAILY_CAP_REACHED' || json.dailyCapReached) {
          setError(
            json.error ||
              "Today's scan capacity is full. You can still edit your pantry manually — scanning resets tomorrow."
          );
          return;
        }
        if (json.code === 'IP_DAILY_CAP_REACHED' || json.ipCapReached) {
          setError(
            json.error ||
              'Too many scans from this network today. You can still edit your pantry manually or try again tomorrow.'
          );
          return;
        }
        setError(
          json.error ||
            "You've used all 2 free scans. Create a free account or upgrade to keep scanning."
        );
        return;
      }
      if (!res.ok || !json.result) {
        setError(json.error || 'Could not verify food in that scan.');
        if (json.visionOffline) {
          setShowManual(true);
          setTimeout(() => textInputRef.current?.focus(), 80);
        }
        return;
      }
      setResult(json.result);
      setEditableItems(json.result.detectedItems || []);
    } catch {
      setError('Network error while scanning. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleShutterPress() {
    if (analyzing) return;
    if (cameraActive && cameraReady && videoRef.current) {
      const vid = videoRef.current;
      if (vid.videoWidth < 8 || vid.videoHeight < 8) return;
      const frame = await inspectAndCompressFrame(vid);
      setPreviewUrl(frame.dataUrl);
      if (frame.tooDark) {
        setError('Too dark to see any food — turn on a light or uncover your camera.');
        return;
      }
      if (frame.tooBlank) {
        setError('No clear food detail detected — point straight at your plate and snap again.');
        return;
      }
      await runScan(frame.dataUrl, textHint);
    } else {
      fileInputRef.current?.click();
    }
  }

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) return;
      const img = new window.Image();
      img.onload = async () => {
        const frame = await inspectAndCompressFrame(img);
        setPreviewUrl(frame.dataUrl);
        if (frame.tooDark) {
          setError('That photo is pitch dark — pick or take a well-lit food photo.');
          return;
        }
        if (frame.tooBlank) {
          setError('No clear food detail detected in that image — try a clearer photo.');
          return;
        }
        await runScan(frame.dataUrl, textHint);
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (!textHint.trim()) return;
    await runScan('', textHint);
  }

  function resetScanner() {
    setResult(null);
    setPreviewUrl('');
    setError('');
  }

  const cornerBase: React.CSSProperties = {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#D9E5C3',
    borderStyle: 'solid',
    borderWidth: 0,
  };

  const meterColor =
    result && result.goalFitScore >= 70
      ? '#58673A'
      : result && result.goalFitScore >= 45
      ? '#C8923B'
      : '#B91C1C';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 94,
        background: 'rgba(8, 10, 7, 0.8)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <style>{`
        @keyframes mamaLaserSweep {
          0%, 100% { top: 8%; opacity: 0.75; }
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

      {/* Full-Bleed Camera / Scanner Stage matching mobile MamaVisionScanModal */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 420,
          height: 'min(680px, 90dvh)',
          borderRadius: 30,
          overflow: 'hidden',
          background: '#0E110D',
          border: '1px solid rgba(255, 252, 247, 0.16)',
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.68)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. FULL-BLEED BACKGROUND LAYER (Keep <video> mounted so stream stays attached across retries) */}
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
              background: 'radial-gradient(circle at 50% 38%, rgba(88,103,58,0.22), #121610 70%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 34px 90px',
              textAlign: 'center',
              gap: 8,
            }}
          >
            <MamaMascot size={78} pose={analyzing ? 'thinking' : 'idle'} />
            <strong
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                color: '#F8F5EF',
              }}
            >
              {cameraDenied ? 'Point or pick a food photo' : 'Starting camera...'}
            </strong>
            <span style={{ fontSize: 13, color: 'rgba(248,245,239,0.66)', lineHeight: 1.45 }}>
              Tap the shutter button below to snap or choose a photo of your plate.
            </span>
          </div>
        ) : null}

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Scanned food"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}

        {/* Top subtle gradient for header legibility */}
        <div
          style={{
            position: 'absolute',
            inset: '0 0 auto 0',
            height: 96,
            background: 'linear-gradient(180deg, rgba(8,10,7,0.68) 0%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* 2. FLOATING TOP HEADER */}
        <div
          style={{
            position: 'relative',
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 16px 0',
          }}
        >
          <button
            type="button"
            aria-label={result || previewUrl ? 'Back' : 'Close scanner'}
            onClick={() => {
              if (result || previewUrl) {
                resetScanner();
              } else {
                stopCamera();
                onClose();
              }
            }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              border: '1px solid rgba(255,255,255,0.18)',
              background: 'rgba(16, 20, 15, 0.65)',
              color: '#FFFFFF',
              backdropFilter: 'blur(10px)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {result || previewUrl ? <ArrowLeft size={19} /> : <X size={19} />}
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              height: 36,
              padding: '0 14px',
              borderRadius: 18,
              background: 'rgba(16, 20, 15, 0.68)',
              border: '1px solid rgba(255,255,255,0.16)',
              backdropFilter: 'blur(10px)',
              color: '#F8F5EF',
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            <ScanLine size={14} color="#D9E5C3" />
            <span>Mama Vision · {goalLabel}</span>
          </div>

          <div
            style={{
              minWidth: 40,
              height: 32,
              padding: '0 9px',
              borderRadius: 16,
              background: 'rgba(16, 20, 15, 0.6)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#D9E5C3',
              fontSize: 11,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isPro ? 'PRO' : `${scansRemaining}/2`}
          </div>
        </div>

        {/* 3. CLEAN 4-CORNER VIEWFINDER RETICLE + SWEEPING LASER BEAM (zero dashed box!) */}
        {!result && (
          <div
            style={{
              position: 'relative',
              zIndex: 10,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 28px',
              pointerEvents: 'none',
            }}
          >
            <div style={{ position: 'relative', width: 236, height: 236 }}>
              <span
                style={{
                  ...cornerBase,
                  top: 0,
                  left: 0,
                  borderTopWidth: 3,
                  borderLeftWidth: 3,
                  borderTopLeftRadius: 18,
                }}
              />
              <span
                style={{
                  ...cornerBase,
                  top: 0,
                  right: 0,
                  borderTopWidth: 3,
                  borderRightWidth: 3,
                  borderTopRightRadius: 18,
                }}
              />
              <span
                style={{
                  ...cornerBase,
                  bottom: 0,
                  left: 0,
                  borderBottomWidth: 3,
                  borderLeftWidth: 3,
                  borderBottomLeftRadius: 18,
                }}
              />
              <span
                style={{
                  ...cornerBase,
                  bottom: 0,
                  right: 0,
                  borderBottomWidth: 3,
                  borderRightWidth: 3,
                  borderBottomRightRadius: 18,
                }}
              />

              {analyzing && (
                <div
                  style={{
                    position: 'absolute',
                    left: 10,
                    right: 10,
                    height: 3,
                    borderRadius: 2,
                    background: '#D9E5C3',
                    boxShadow: '0 0 16px #D9E5C3, 0 0 28px #58673A',
                    animation: 'mamaLaserSweep 1.5s ease-in-out infinite',
                  }}
                />
              )}
            </div>

            <span
              style={{
                marginTop: 14,
                padding: '5px 12px',
                borderRadius: 12,
                background: 'rgba(12, 15, 10, 0.62)',
                color: 'rgba(248, 245, 239, 0.88)',
                fontSize: 12.5,
                fontWeight: 600,
                textAlign: 'center',
              }}
            >
              {analyzing
                ? target === 'plate'
                  ? `Reading your plate for ${goalLabel}...`
                  : 'Spotting ingredients in your kitchen...'
                : target === 'plate'
                ? 'Frame your plate, takeout, or drink'
                : 'Frame your open fridge or counter ingredients'}
            </span>
          </div>
        )}

        {/* 4. BOTTOM SHUTTER DOCK OR WARM CREAM RESULT SHEET */}
        {result ? (
          <div
            style={{
              position: 'relative',
              zIndex: 25,
              background: '#FAF7F2',
              color: '#242820',
              borderTopLeftRadius: 26,
              borderTopRightRadius: 26,
              padding: '18px 18px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              maxHeight: '74%',
              overflowY: 'auto',
              boxShadow: '0 -14px 40px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: 10.5,
                    fontWeight: 800,
                    letterSpacing: '0.7px',
                    color: '#58673A',
                    textTransform: 'uppercase',
                  }}
                >
                  {result.scanTarget === 'ingredients'
                    ? 'INGREDIENTS DETECTED'
                    : `${goalLabel.toUpperCase()} CHECK`}
                </span>
                <h3
                  style={{
                    margin: '2px 0 0',
                    fontFamily: 'var(--font-serif), Georgia, serif',
                    fontSize: 22,
                    lineHeight: 1.15,
                  }}
                >
                  {result.dishName}
                </h3>
              </div>

              {result.scanTarget === 'plate' && (
                <div
                  style={{
                    padding: '6px 12px',
                    borderRadius: 14,
                    background: '#FFFFFF',
                    border: '1px solid rgba(36,40,32,0.1)',
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  <strong style={{ display: 'block', fontSize: 18, color: meterColor, lineHeight: 1.1 }}>
                    {result.goalFitScore}%
                  </strong>
                  <span style={{ fontSize: 10, fontWeight: 700, color: '#666B5F' }}>Goal Fit</span>
                </div>
              )}
            </div>

            {result.scanTarget === 'plate' && (
              <>
                <div
                  style={{
                    height: 8,
                    borderRadius: 5,
                    background: 'rgba(36, 40, 32, 0.1)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${result.goalFitScore}%`,
                      background: meterColor,
                      borderRadius: 5,
                    }}
                  />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 999,
                      background: '#FFFFFF',
                      border: '1px solid rgba(36,40,32,0.08)',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#242820',
                    }}
                  >
                    <Dumbbell size={13} color="#58673A" />
                    {result.proteinEstimate}
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 999,
                      background: '#FFFFFF',
                      border: '1px solid rgba(36,40,32,0.08)',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#242820',
                    }}
                  >
                    <Activity size={13} color="#58673A" />
                    {result.impactTag}
                  </span>
                </div>
              </>
            )}

            {editableItems.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {editableItems.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      result.scanTarget === 'ingredients' &&
                      setEditableItems((prev) => prev.filter((x) => x !== item))
                    }
                    style={{
                      padding: '5px 10px',
                      borderRadius: 10,
                      border: '1px solid rgba(88,103,58,0.25)',
                      background: 'rgba(88,103,58,0.1)',
                      color: '#242820',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: result.scanTarget === 'ingredients' ? 'pointer' : 'default',
                    }}
                  >
                    {item}
                    {result.scanTarget === 'ingredients' ? ' ×' : ''}
                  </button>
                ))}
              </div>
            )}

            {/* Mama's Live Verdict Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: '#FFFFFF',
                border: '1px solid rgba(36,40,32,0.08)',
                borderRadius: 16,
                padding: '11px 12px',
              }}
            >
              <MamaMascot size={44} pose="happy" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.4 }}>
                  {result.mamaVerdict}
                </div>
                {result.quickFixTip && (
                  <div style={{ fontSize: 12, color: '#58673A', fontWeight: 600, marginTop: 3 }}>
                    Tip: {result.quickFixTip}
                  </div>
                )}
              </div>
            </div>

            {/* Result Actions */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                aria-label="Retake"
                onClick={resetScanner}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  border: '1px solid rgba(36,40,32,0.14)',
                  background: '#FFFFFF',
                  color: '#242820',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <RefreshCw size={17} />
              </button>

              {result.scanTarget === 'ingredients' ? (
                <button
                  type="button"
                  onClick={() => {
                    const chosen = editableItems.length ? editableItems : [result.dishName];
                    const chosenSet = new Set(chosen.map((c) => c.toLowerCase()));
                    const structured = (result.pantryItems || []).filter((p) =>
                      chosenSet.has(p.name.toLowerCase())
                    );
                    const finalRecords: PantryItemRecord[] =
                      structured.length > 0
                        ? structured
                        : chosen.map((name) => ({
                            name,
                            quantity: null,
                            category: 'pantryStaples',
                          }));
                    onApplyIngredients(chosen, finalRecords);
                  }}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 23,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 14.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    cursor: 'pointer',
                  }}
                >
                  <PlayCircle size={17} />
                  <span>Show Meals With These</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onLogScannedPlate(result)}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 23,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 14.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    cursor: 'pointer',
                  }}
                >
                  <CheckCircle2 size={17} />
                  <span>Log Plate (+{result.goalDelta}% Today)</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              position: 'relative',
              zIndex: 20,
              padding: '16px 16px 20px',
              background: 'linear-gradient(180deg, transparent 0%, rgba(10,13,9,0.88) 28%, rgba(10,13,9,0.96) 100%)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  background: 'rgba(185, 28, 28, 0.25)',
                  border: '1px solid rgba(248, 113, 113, 0.45)',
                  color: '#FECACA',
                  borderRadius: 14,
                  padding: '9px 12px',
                  fontSize: 12.5,
                  lineHeight: 1.4,
                }}
              >
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            {showManual && (
              <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8 }}>
                <input
                  ref={textInputRef}
                  type="text"
                  value={textHint}
                  onChange={(e) => setTextHint(e.target.value)}
                  placeholder={
                    target === 'plate'
                      ? 'Type plate (e.g. Jollof rice & grilled chicken)...'
                      : 'Type ingredients (e.g. eggs, plantain, spinach)...'
                  }
                  style={{
                    flex: 1,
                    height: 42,
                    borderRadius: 21,
                    border: '1px solid rgba(255,252,247,0.22)',
                    background: 'rgba(255,252,247,0.1)',
                    color: '#F8F5EF',
                    padding: '0 14px',
                    fontSize: 13,
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={!textHint.trim() || analyzing}
                  aria-label="Check typed meal"
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    border: 'none',
                    background: '#D9E5C3',
                    color: '#141712',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <ArrowRight size={18} />
                </button>
              </form>
            )}

            {/* 2-Way Scan Mode Switch Pill */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 4,
                padding: 4,
                borderRadius: 20,
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.12)',
                alignSelf: 'center',
                width: '100%',
                maxWidth: 290,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setTarget('plate');
                  setError('');
                }}
                style={{
                  height: 32,
                  borderRadius: 16,
                  border: 'none',
                  background: target === 'plate' ? '#58673A' : 'transparent',
                  color: '#FFFFFF',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Scan Plate
              </button>
              <button
                type="button"
                onClick={() => {
                  setTarget('ingredients');
                  setError('');
                }}
                style={{
                  height: 32,
                  borderRadius: 16,
                  border: 'none',
                  background: target === 'ingredients' ? '#58673A' : 'transparent',
                  color: '#FFFFFF',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Scan Fridge / Pot
              </button>
            </div>

            {/* Classic Camera Shutter Row: Gallery · Big Shutter Ring · Keypad */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-around',
                paddingTop: 2,
              }}
            >
              <button
                type="button"
                aria-label="Pick photo from gallery"
                disabled={analyzing}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Images size={20} />
              </button>

              <button
                type="button"
                aria-label="Snap photo"
                disabled={analyzing}
                onClick={() => void handleShutterPress()}
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  border: '3.5px solid #FFFFFF',
                  background: 'rgba(255,255,255,0.15)',
                  padding: 5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: analyzing ? 0.5 : 1,
                }}
              >
                <span
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    background: '#FFFFFF',
                  }}
                />
              </button>

              <button
                type="button"
                aria-label="Type meal manually"
                disabled={analyzing}
                onClick={() => {
                  setShowManual((v) => {
                    const next = !v;
                    if (next) setTimeout(() => textInputRef.current?.focus(), 60);
                    return next;
                  });
                }}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: showManual ? '#58673A' : 'rgba(255,255,255,0.1)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Keyboard size={20} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
