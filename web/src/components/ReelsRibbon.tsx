'use client';

import { useRef, useState } from 'react';
import { ArrowUpRight, Volume2, VolumeX } from 'lucide-react';

interface Reel {
  src: string;
  poster: string;
  tag: string;
  title: string;
  meta: string;
  author: string;
}

const REELS: Reel[] = [
  { src: '/assets/videos/plantain-eggs.mp4', poster: '/assets/photos/hero-plantain-eggs.jpg', tag: '10 MIN', title: 'Dodo & Peppered Eggs', meta: '1 Pan · ₦2,500 est.', author: 'aramideskitchen' },
  { src: '/assets/videos/jollof-chicken.mp4', poster: '/assets/photos/hero-jollof-chicken.jpg', tag: '18 MIN', title: 'Jollof Rice & Chicken', meta: '1 Pot · ₦3,200 est.', author: 'thehotburner' },
  { src: '/assets/videos/garlic-pasta.mp4', poster: '/assets/photos/dish-garlic-pasta.jpg', tag: '12 MIN', title: 'Garlic Butter Pasta', meta: '1 Pan · £1.80 est.', author: 'proteinclubnews' },
  { src: '/assets/videos/salmon-greens.mp4', poster: '/assets/photos/dish-salmon-greens.jpg', tag: 'HIGH PROTEIN', title: 'Salmon & Garlic Greens', meta: '15 Min · $3.90 est.', author: 'freddiecipoletti' },
  { src: '/assets/videos/fried-rice.mp4', poster: '/assets/photos/dish-fried-rice.jpg', tag: '10 MIN', title: '10-Min Egg Fried Rice', meta: '1 Pan · $1.70 est.', author: 'chefprex' },
  { src: '/assets/videos/honey-chicken.mp4', poster: '/assets/photos/dish-honey-chicken.jpg', tag: 'HIGH PROTEIN', title: 'Honey Garlic Chicken', meta: '15 Min · £2.90 est.', author: 'ayeshafoodartistry' },
  { src: '/assets/videos/tomato-eggs.mp4', poster: '/assets/photos/dish-yam-egg.jpg', tag: 'LIGHT', title: 'Spiced Tomato Eggs', meta: '12 Min · ₦1,900 est.', author: 'harka_cooks' },
  { src: '/assets/videos/spicy-noodles.mp4', poster: '/assets/photos/dish-spicy-noodles.jpg', tag: '5 MIN', title: 'Chili Oil Noodles', meta: '5 Min · £1.20 est.', author: 'recipie.my' },
];

export function ReelsRibbon() {
  const [unmutedIdx, setUnmutedIdx] = useState<number | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  function toggleSound(idx: number) {
    const next = unmutedIdx === idx ? null : idx;
    setUnmutedIdx(next);
    videoRefs.current.forEach((v, i) => {
      if (!v) return;
      v.muted = i !== next;
      if (i === next) {
        v.play().catch(() => {});
      }
    });
  }

  return (
    <section className="reels-section" id="reels">
      <div className="section-inner">
        <div className="reels-header">
          <div>
            <div className="section-kicker">Inside the Feed</div>
            <h2 className="section-title">Scroll food made for you.</h2>
          </div>
          <span className="reels-hint">Tap any clip for sound</span>
        </div>
      </div>

      <div className="reels-viewport">
        <div className="reels-track">
          {[...REELS, ...REELS].map((reel, i) => {
            const isDup = i >= REELS.length;
            const isSoundOn = unmutedIdx === i;
            return (
              <article
                key={`${reel.author}-${i}`}
                className="reel-card"
                aria-hidden={isDup || undefined}
                onClick={() => toggleSound(i)}
              >
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  src={reel.src}
                  poster={reel.poster}
                  autoPlay
                  muted={!isSoundOn}
                  loop
                  playsInline
                  preload="metadata"
                />
                <div className="reel-top">
                  <span className="reel-tag">{reel.tag}</span>
                  <button
                    type="button"
                    className="reel-sound-btn"
                    aria-label={isSoundOn ? 'Mute reel' : 'Unmute reel'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSound(i);
                    }}
                  >
                    {isSoundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  </button>
                </div>
                <div className="reel-scrim">
                  <h3>{reel.title}</h3>
                  <div className="reel-meta">{reel.meta}</div>
                  <a
                    href={`https://www.tiktok.com/@${reel.author}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="reel-credit"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>TikTok &middot; @{reel.author}</span>
                    <ArrowUpRight size={12} />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
