'use client';

import { useState } from 'react';
import { Check, Play, RefreshCw, VideoOff } from 'lucide-react';
import type { ThreeDayPlanSlot } from '@/lib/pantryPlanner';
import { isRealVideoCoverUrl } from '@/lib/placeholders';
import type { MealItem } from '@/lib/types';
import { MamaPlatePlaceholder } from './MamaPlatePlaceholder';

export interface PlanCardMediaInfo {
  streamUrl: string;
  coverUrl: string;
  author: string;
  status: 'idle' | 'loading' | 'ready' | 'none';
}

interface ThreeDayPlanCardsProps {
  slots: ThreeDayPlanSlot[];
  lowStockLabels?: string[];
  mediaByMealId: Record<string, PlanCardMediaInfo>;
  compact?: boolean;
  onPlayMeal: (meal: MealItem) => void;
  onKeepSlot: (slot: ThreeDayPlanSlot) => void;
  onAnotherSlot: (slot: ThreeDayPlanSlot) => void;
  onRemoveKept: (planId: string) => void;
}

function PlanPosterCard({
  slot,
  media,
  compact = false,
  onPlayMeal,
  onKeepSlot,
  onAnotherSlot,
  onRemoveKept,
}: {
  slot: ThreeDayPlanSlot;
  media?: PlanCardMediaInfo;
  compact?: boolean;
  onPlayMeal: (meal: MealItem) => void;
  onKeepSlot: (slot: ThreeDayPlanSlot) => void;
  onAnotherSlot: (slot: ThreeDayPlanSlot) => void;
  onRemoveKept: (planId: string) => void;
}) {
  const meal = slot.meal;
  const [coverFailed, setCoverFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const cardWidth = compact ? 156 : 168;

  if (!meal) {
    return (
      <div
        style={{
          flex: `0 0 ${cardWidth}px`,
          scrollSnapAlign: 'start',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '3 / 4',
            borderRadius: 18,
            overflow: 'hidden',
            background: '#1B1F18',
            border: '1px solid rgba(255,252,247,0.1)',
          }}
        >
          <MamaPlatePlaceholder variant="dark" iconSize="62%" />
          <span
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              fontSize: 11,
              fontWeight: 700,
              color: 'rgba(248,245,239,0.72)',
            }}
          >
            {slot.dayLabel}
          </span>
        </div>
      </div>
    );
  }

  const rawCover = media?.coverUrl || meal.poster;
  const hasRealCover = isRealVideoCoverUrl(rawCover) && !coverFailed;
  const hasCachedVideo = Boolean(media?.streamUrl) && !videoFailed;
  const isResolving = media?.status === 'loading';
  const showNoVideo =
    !isResolving && !hasCachedVideo && (media?.status === 'none' || videoFailed);
  const isKept = slot.status === 'kept';

  const pantryShort =
    slot.matchedPantryNames.length > 0
      ? slot.matchedPantryNames.slice(0, 2).join(', ')
      : null;

  return (
    <article
      style={{
        flex: `0 0 ${cardWidth}px`,
        scrollSnapAlign: 'start',
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
      }}
    >
      {/* Portrait Poster Frame — mirrors the vertical feed cards */}
      <button
        type="button"
        onClick={() => onPlayMeal(meal)}
        aria-label={`Play ${meal.title} in feed`}
        style={{
          position: 'relative',
          display: 'block',
          width: '100%',
          aspectRatio: '3 / 4',
          borderRadius: 18,
          overflow: 'hidden',
          padding: 0,
          margin: 0,
          border: isKept
            ? '1.5px solid rgba(217, 229, 195, 0.72)'
            : '1px solid rgba(255, 252, 247, 0.14)',
          background: '#1B1F18',
          cursor: 'pointer',
          textAlign: 'left',
          boxShadow: '0 8px 20px rgba(0, 0, 0, 0.34)',
        }}
      >
        <MamaPlatePlaceholder variant="dark" iconSize="62%" />

        {hasRealCover && (
          <img
            src={rawCover}
            alt={meal.title}
            onError={() => setCoverFailed(true)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}

        {hasCachedVideo && (
          <video
            src={media!.streamUrl}
            poster={hasRealCover ? rawCover : undefined}
            muted
            loop
            playsInline
            autoPlay
            preload="metadata"
            onError={() => setVideoFailed(true)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}

        {/* Calm cinematic scrim for clean legibility */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(8,10,7,0.52) 0%, rgba(8,10,7,0) 34%, rgba(8,10,7,0.18) 60%, rgba(8,10,7,0.92) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Top hairline row: Day label + subtle play / uncached indicator */}
        <div
          style={{
            position: 'absolute',
            top: 9,
            left: 10,
            right: 9,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 4,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.2px',
              color: isKept ? '#D9E5C3' : '#FFFCF7',
              textShadow: '0 1px 4px rgba(0,0,0,0.75)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            {isKept && <Check size={11} strokeWidth={2.8} />}
            <span>{slot.dayLabel}</span>
          </span>

          {hasCachedVideo ? (
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                background: 'rgba(12, 15, 11, 0.58)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                backdropFilter: 'blur(6px)',
              }}
            >
              <Play size={10} fill="currentColor" style={{ marginLeft: 1 }} />
            </span>
          ) : showNoVideo ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                padding: '2px 6px',
                borderRadius: 999,
                background: 'rgba(12, 15, 11, 0.65)',
                color: 'rgba(248,245,239,0.78)',
                fontSize: 9.5,
                fontWeight: 600,
              }}
            >
              <VideoOff size={9.5} />
              <span>No video</span>
            </span>
          ) : null}
        </div>

        {/* Bottom dish caption overlaid directly inside the portrait frame */}
        <div
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            bottom: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <strong
            style={{
              fontSize: compact ? 13 : 13.5,
              lineHeight: 1.2,
              fontWeight: 700,
              color: '#FFFCF7',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textShadow: '0 1px 4px rgba(0,0,0,0.7)',
            }}
          >
            {meal.title}
          </strong>
          <span
            style={{
              fontSize: 11,
              color: 'rgba(248, 245, 239, 0.78)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {meal.time}m{pantryShort ? ` · ${pantryShort}` : ''}
          </span>
        </div>
      </button>

      {/* Clean minimal action pair beneath poster */}
      {isKept && slot.keptPlanId ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: '#D9E5C3',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            <Check size={12} strokeWidth={2.5} />
            Kept
          </span>
          <button
            type="button"
            onClick={() => onRemoveKept(slot.keptPlanId!)}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'rgba(248,245,239,0.58)',
              fontSize: 11.5,
              fontWeight: 600,
              padding: '2px 4px',
              cursor: 'pointer',
            }}
          >
            Remove
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            onClick={() => onKeepSlot(slot)}
            style={{
              flex: 1,
              height: 30,
              borderRadius: 15,
              border: 'none',
              background: '#58673A',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
          >
            <Check size={12} strokeWidth={2.6} />
            <span>Keep</span>
          </button>
          <button
            type="button"
            aria-label={`Another dish for ${slot.dayLabel}`}
            onClick={() => onAnotherSlot(slot)}
            style={{
              height: 30,
              padding: '0 10px',
              borderRadius: 15,
              border: '1px solid rgba(255,252,247,0.16)',
              background: 'rgba(255,252,247,0.06)',
              color: 'rgba(248,245,239,0.88)',
              fontSize: 11.5,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <RefreshCw size={11} />
            <span>Another</span>
          </button>
        </div>
      )}
    </article>
  );
}

export function ThreeDayPlanCards({
  slots,
  lowStockLabels = [],
  mediaByMealId,
  compact = false,
  onPlayMeal,
  onKeepSlot,
  onAnotherSlot,
  onRemoveKept,
}: ThreeDayPlanCardsProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Horizontal snap strip of 3 vertical reel posters */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          overflowX: 'auto',
          scrollSnapType: 'x mandatory',
          paddingBottom: 4,
          marginRight: -6,
          paddingRight: 6,
          scrollbarWidth: 'none',
        }}
      >
        {slots.map((slot) => (
          <PlanPosterCard
            key={`${slot.dateKey}-${slot.meal?.id || 'empty'}`}
            slot={slot}
            media={slot.meal ? mediaByMealId[slot.meal.id] : undefined}
            compact={compact}
            onPlayMeal={onPlayMeal}
            onKeepSlot={onKeepSlot}
            onAnotherSlot={onAnotherSlot}
            onRemoveKept={onRemoveKept}
          />
        ))}
      </div>

      {/* Quiet single-line low stock note instead of a heavy yellow box */}
      {lowStockLabels.length > 0 && (
        <span
          style={{
            fontSize: 11.5,
            color: 'rgba(243, 217, 139, 0.85)',
            lineHeight: 1.35,
          }}
        >
          Low: {lowStockLabels.slice(0, 3).join(' · ')}
        </span>
      )}
    </div>
  );
}
