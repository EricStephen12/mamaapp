'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, ImagePlus, ScanLine, Sparkles, Upload, X } from 'lucide-react';
import type { GoalId, VisionScanResult, VisionScanTarget } from '@/lib/types';
import { MamaMascot } from './MamaMascot';

interface VisionScanModalProps {
  goal: GoalId;
  goalLabel: string;
  scansRemaining: number;
  isPro: boolean;
  onClose: () => void;
  onConsumedScan: () => void;
  onLogScannedPlate: (result: VisionScanResult) => void;
  onApplyIngredients: (items: string[]) => void;
}

interface CompressedFrame {
  dataUrl: string;
  tooDark: boolean;
  tooBlank: boolean;
}

/**
 * Compresses photo/webcam frame to <=640px JPEG AND inspects real pixel luminance & contrast
 * so covered-lens / pitch-black / blank photos are rejected immediately in 0ms without wasting a scan!
 */
async function inspectAndCompressFrame(
  source: HTMLVideoElement | HTMLImageElement
): Promise<CompressedFrame> {
  const canvas = document.createElement('canvas');
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(srcW || 640, srcH || 640));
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
      // Sample every 16th pixel across the frame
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
        // Pitch black / covered camera lens or pure blown-out white or flat featureless wall
        if (mean < 22) tooDark = true;
        else if (mean > 247 || stdDev < 8.5) tooBlank = true;
      }
    } catch {
      // ignore canvas taint errors on local files (FileReader dataURLs are always same-origin)
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.64),
    tooDark,
    tooBlank,
  };
}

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
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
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
    setCameraOpen(false);
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function startCamera() {
    setCameraErr('');
    setError('');
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraErr('Live camera unavailable in this browser — upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraErr('Camera permission denied — choose a photo or type your plate below.');
    }
  }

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
      };
      if (!res.ok || !json.result) {
        setError(json.error || 'Could not verify food in that scan.');
        if (json.visionOffline) {
          setTimeout(() => textInputRef.current?.focus(), 80);
        }
        return;
      }
      onConsumedScan();
      setResult(json.result);
      setEditableItems(json.result.detectedItems || []);
    } catch {
      setError('Network error while scanning. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function captureWebcamFrame() {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth < 8 || vid.videoHeight < 8) {
      setError('Camera is still warming up — wait a second and tap Snap again.');
      return;
    }
    const frame = await inspectAndCompressFrame(vid);
    stopCamera();
    setPreviewUrl(frame.dataUrl);

    if (frame.tooDark) {
      setError(
        'That photo is pitch dark — uncover your camera or turn on a light so Mama can actually see your food.'
      );
      return;
    }
    if (frame.tooBlank) {
      setError(
        'No food detail detected (frame looks blank or blurry) — point straight at your plate and snap again.'
      );
      return;
    }

    await runScan(frame.dataUrl, textHint);
  }

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopCamera();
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
          setError(
            'That photo is too dark to see any food — take a brighter photo of your plate.'
          );
          return;
        }
        if (frame.tooBlank) {
          setError(
            'That image looks blank or lacks food detail — upload a clear photo of your meal.'
          );
          return;
        }
        await runScan(frame.dataUrl, textHint);
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  }

  async function handleTextSubmit(e: FormEvent) {
    e.preventDefault();
    if (!textHint.trim()) {
      setError('Type what is on your plate (e.g. "Jollof rice & grilled chicken") or snap a clear photo.');
      return;
    }
    // Score typed meal directly (passes previewUrl only if user wants, or text-only if photo failed)
    await runScan('', textHint);
  }

  function resetScan() {
    setResult(null);
    setPreviewUrl('');
    setError('');
    setCameraErr('');
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 92,
        background: 'rgba(8, 10, 7, 0.78)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: '#141812',
          border: '1px solid rgba(255, 252, 247, 0.14)',
          borderRadius: 28,
          padding: 20,
          color: '#F8F5EF',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.6)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <MamaMascot size={40} pose={analyzing ? 'thinking' : result ? 'happy' : 'idle'} />
            <div>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22 }}>
                Mama Scan
              </h2>
              <p style={{ margin: 0, fontSize: 12, color: 'rgba(248,245,239,0.62)' }}>
                {isPro
                  ? `Checking for ${goalLabel}`
                  : `${scansRemaining} free scan${scansRemaining === 1 ? '' : 's'} left today · ${goalLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close scanner"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              border: '1px solid rgba(255,252,247,0.14)',
              background: 'rgba(255,252,247,0.08)',
              color: '#F8F5EF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: 4,
            borderRadius: 14,
            background: 'rgba(255,252,247,0.06)',
            marginBottom: 14,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setTarget('plate');
              resetScan();
            }}
            style={{
              height: 36,
              borderRadius: 10,
              border: 'none',
              background: target === 'plate' ? '#58673A' : 'transparent',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Check Plate
          </button>
          <button
            type="button"
            onClick={() => {
              setTarget('ingredients');
              resetScan();
            }}
            style={{
              height: 36,
              borderRadius: 10,
              border: 'none',
              background: target === 'ingredients' ? '#58673A' : 'transparent',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Fridge / Pantry
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={handleFilePicked}
        />

        {/* Viewfinder / Preview Box */}
        {!result && (
          <div
            style={{
              position: 'relative',
              height: 230,
              borderRadius: 20,
              overflow: 'hidden',
              background: '#0D100B',
              border: '1.5px dashed rgba(217, 229, 195, 0.34)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            {cameraOpen ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  onLoadedData={() => setCameraReady(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={() => void captureWebcamFrame()}
                  style={{
                    position: 'absolute',
                    bottom: 14,
                    height: 42,
                    padding: '0 20px',
                    borderRadius: 21,
                    border: '2px solid #D9E5C3',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: 13.5,
                    opacity: cameraReady ? 1 : 0.6,
                    cursor: cameraReady ? 'pointer' : 'wait',
                  }}
                >
                  {cameraReady ? 'Snap Photo' : 'Starting camera...'}
                </button>
              </>
            ) : previewUrl ? (
              <>
                <img
                  src={previewUrl}
                  alt="Captured preview"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                {analyzing ? (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'rgba(12, 16, 10, 0.62)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    <ScanLine size={34} color="#D9E5C3" />
                    <strong style={{ fontSize: 13.5, color: '#D9E5C3' }}>
                      Mama is inspecting your {target === 'plate' ? 'plate' : 'ingredients'}...
                    </strong>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={resetScan}
                    style={{
                      position: 'absolute',
                      bottom: 12,
                      height: 36,
                      padding: '0 16px',
                      borderRadius: 18,
                      border: '1px solid rgba(255,252,247,0.28)',
                      background: 'rgba(14, 18, 12, 0.84)',
                      color: '#F8F5EF',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Retake Photo
                  </button>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '0 20px' }}>
                <ImagePlus size={32} color="#D9E5C3" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>
                  {target === 'plate'
                    ? 'Snap a clear, well-lit photo of your meal'
                    : 'Snap your fridge or counter ingredients'}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(248,245,239,0.58)', marginBottom: 14 }}>
                  Checks macros &amp; oil for {goalLabel}
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      height: 38,
                      padding: '0 15px',
                      borderRadius: 19,
                      border: 'none',
                      background: '#58673A',
                      color: '#FFFFFF',
                      fontSize: 12.5,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={14} />
                    <span>Upload / Take Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    style={{
                      height: 38,
                      padding: '0 14px',
                      borderRadius: 19,
                      border: '1px solid rgba(255,252,247,0.2)',
                      background: 'rgba(255,252,247,0.08)',
                      color: '#F8F5EF',
                      fontSize: 12.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <Camera size={14} />
                    <span>Live Camera</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {cameraErr && (
          <div style={{ fontSize: 12.5, color: '#FBBF24', marginBottom: 10 }}>{cameraErr}</div>
        )}
        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              background: 'rgba(248, 113, 113, 0.14)',
              border: '1px solid rgba(248, 113, 113, 0.35)',
              color: '#FCA5A5',
              borderRadius: 14,
              padding: '10px 12px',
              fontSize: 12.5,
              lineHeight: 1.45,
              marginBottom: 12,
            }}
          >
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {!result ? (
          <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              ref={textInputRef}
              type="text"
              value={textHint}
              onChange={(e) => setTextHint(e.target.value)}
              placeholder={
                target === 'plate'
                  ? 'Or type your dish (e.g. Jollof rice & chicken)...'
                  : 'Or type ingredients (e.g. eggs, spinach, sardines)...'
              }
              style={{
                flex: 1,
                height: 42,
                borderRadius: 21,
                border: '1px solid rgba(255,252,247,0.16)',
                background: 'rgba(255,252,247,0.06)',
                color: '#F8F5EF',
                padding: '0 14px',
                fontSize: 13,
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={analyzing}
              style={{
                height: 42,
                padding: '0 16px',
                borderRadius: 21,
                border: 'none',
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {analyzing ? '...' : 'Check'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {previewUrl && (
              <img
                src={previewUrl}
                alt={result.dishName}
                style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 16 }}
              />
            )}

            <div
              style={{
                background: 'rgba(255,252,247,0.06)',
                border: '1px solid rgba(255,252,247,0.12)',
                borderRadius: 18,
                padding: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 17 }}>{result.dishName}</strong>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: 12,
                    background: 'rgba(88, 103, 58, 0.45)',
                    color: '#D9E5C3',
                    fontSize: 11.5,
                    fontWeight: 800,
                  }}
                >
                  {result.goalFitScore}% fit · +{result.goalDelta}%
                </span>
              </div>

              <div style={{ fontSize: 12, color: '#D9E5C3', marginTop: 4, fontWeight: 700 }}>
                {result.impactTag} · {result.proteinEstimate}
              </div>

              <p style={{ margin: '8px 0 6px', fontSize: 13.5, lineHeight: 1.45 }}>
                &ldquo;{result.mamaVerdict}&rdquo;
              </p>

              <div style={{ fontSize: 12, color: 'rgba(248,245,239,0.68)' }}>
                Tip: {result.quickFixTip}
              </div>
            </div>

            {result.scanTarget === 'ingredients' && editableItems.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {editableItems.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      setEditableItems((prev) => prev.filter((x) => x !== item))
                    }
                    style={{
                      padding: '5px 10px',
                      borderRadius: 12,
                      border: '1px solid rgba(217,229,195,0.35)',
                      background: 'rgba(88,103,58,0.3)',
                      color: '#F8F5EF',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {item} &times;
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={resetScan}
                style={{
                  height: 44,
                  padding: '0 16px',
                  borderRadius: 22,
                  border: '1px solid rgba(255,252,247,0.18)',
                  background: 'transparent',
                  color: '#F8F5EF',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Scan again
              </button>

              {result.scanTarget === 'plate' ? (
                <button
                  type="button"
                  onClick={() => onLogScannedPlate(result)}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 22,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 14,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                >
                  <Check size={16} />
                  <span>Log Plate (+{result.goalDelta}%)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onApplyIngredients(editableItems)}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 22,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 14,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={15} />
                  <span>Match My Feed</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
