import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Linking,
  PanResponder,
  Animated,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MealImageService } from '../services/mealImageService';
import { API_BASE_URL } from '../services/api/client';
import { MamaPlatePlaceholder } from './common/MamaPlatePlaceholder';

interface MealVideoPlayerProps {
  videoId?: string;
  videoUrl: string;
  posterUrl?: string;
  isActive: boolean;
  /** Auto-duck / mute video audio whenever Mama is listening or speaking */
  ducked?: boolean;
  /** Hide built-in sound/creator pills when hosted inside the full-screen glass stream */
  minimalChrome?: boolean;
  /** External mute control for full-screen feed */
  externalMuted?: boolean;
  /** Playback speed multiplier (e.g. 2 while user holds for 2x) */
  playbackSpeed?: number;
  /** Show razor-thin bottom progress bar that thickens & scrubs on drag */
  showScrubber?: boolean;
  /** Bottom inset offset for scrubber bar */
  scrubberBottom?: number;
  /** Called if playback still fails after automatic retry (e.g. stale CDN URL) */
  onPlaybackFailed?: (videoUrl: string) => void;
  creator?: {
    nickname: string;
    unique_id: string;
    avatar?: string;
  };
  style?: StyleProp<ViewStyle>;
  soundPillTop?: number;
  creatorPillBottom?: number;
}

const TIKTOK_HOST_REGEX = /(^|\.)(tiktokcdn|tiktokcdn-us|tiktokcdn-eu|tiktokv|tiktok|ibytedtos|byteoversea)\./i;
const MOBILE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function isDirectTikTokCdnUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return TIKTOK_HOST_REGEX.test(host);
  } catch {
    return false;
  }
}

function buildStreamProxyUrl(videoUrl: string): string {
  return `${API_BASE_URL}/api/videos/stream?url=${encodeURIComponent(videoUrl.trim())}`;
}

function buildVideoSource(videoUrl: string) {
  const cleanUrl = (videoUrl || '').trim();
  if (!cleanUrl) return null;

  if (isDirectTikTokCdnUrl(cleanUrl)) {
    return {
      uri: cleanUrl,
      contentType: 'progressive' as const,
      useCaching: false,
      headers: {
        Referer: 'https://www.tiktok.com/',
        'User-Agent': MOBILE_USER_AGENT,
      },
    };
  }

  return {
    uri: cleanUrl,
    contentType: 'progressive' as const,
    useCaching: false,
  };
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

// Global guard guaranteeing only ONE video player can ever play or emit sound at once
let activeNativePlayer: { pause: () => void; muted: boolean } | null = null;

function claimActivePlayer(p: { pause: () => void; muted: boolean; play: () => void }) {
  if (activeNativePlayer && activeNativePlayer !== p) {
    try {
      activeNativePlayer.muted = true;
      activeNativePlayer.pause();
    } catch {}
  }
  activeNativePlayer = p;
  try {
    p.play();
  } catch {}
}

function releaseActivePlayer(p: { pause: () => void; muted: boolean }) {
  try {
    p.muted = true;
    p.pause();
  } catch {}
  if (activeNativePlayer === p) {
    activeNativePlayer = null;
  }
}

export const MealVideoPlayer: React.FC<MealVideoPlayerProps> = ({
  videoId,
  videoUrl,
  posterUrl,
  isActive,
  ducked = false,
  minimalChrome = false,
  externalMuted,
  playbackSpeed = 1,
  showScrubber = false,
  scrubberBottom = 0,
  onPlaybackFailed,
  creator,
  style,
  soundPillTop = 14,
  creatorPillBottom = 14,
}) => {
  const [isMuted, setIsMuted] = useState(true);
  const [errorState, setErrorState] = useState<{ url: string; failed: boolean }>({
    url: '',
    failed: false,
  });
  const [readyUrl, setReadyUrl] = useState<string>('');
  const [progress, setProgress] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const hasError = errorState.url === videoUrl && errorState.failed;
  const isReady = readyUrl === videoUrl;

  const isActiveRef = useRef(isActive);
  const isMountedRef = useRef(true);
  const isScrubbingRef = useRef(false);
  const trackWidthRef = useRef(1);
  const durationRef = useRef(0);
  const retryCountRef = useRef(0);
  const usingProxyRef = useRef(false);
  const reportedFailureRef = useRef<string>('');
  const onPlaybackFailedRef = useRef(onPlaybackFailed);
  const bufferPulse = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    if (!isActive || isReady || hasError) {
      bufferPulse.setValue(0.3);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bufferPulse, {
          toValue: 0.92,
          duration: 620,
          useNativeDriver: true,
        }),
        Animated.timing(bufferPulse, {
          toValue: 0.25,
          duration: 620,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isActive, isReady, hasError, bufferPulse]);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    onPlaybackFailedRef.current = onPlaybackFailed;
  }, [onPlaybackFailed]);

  const videoSource = useMemo(() => buildVideoSource(videoUrl), [videoUrl]);

  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = true;
    p.muted = true;
    p.bufferOptions = {
      preferredForwardBufferDuration: 6,
      waitsToMinimizeStalling: true,
    };
    p.timeUpdateEventInterval = showScrubber ? 0.25 : 0;
    if (isActiveRef.current) {
      claimActivePlayer(p);
    }
  });
  const playerRef = useRef(player);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  // Hard cleanup on unmount so outgoing players never keep playing audio in the background
  useEffect(() => {
    isMountedRef.current = true;
    const instance = player;
    return () => {
      isMountedRef.current = false;
      releaseActivePlayer(instance);
    };
  }, [player]);

  // Reset retry state whenever URL changes
  useEffect(() => {
    retryCountRef.current = 0;
    usingProxyRef.current = false;
  }, [videoUrl]);

  const getFallbackSource = useMemo(() => {
    return () => {
      if (!usingProxyRef.current && isDirectTikTokCdnUrl(videoUrl)) {
        usingProxyRef.current = true;
        return buildVideoSource(buildStreamProxyUrl(videoUrl));
      }
      return videoSource;
    };
  }, [videoUrl, videoSource]);

  useEffect(() => {
    const attemptRetryOrFail = (reason: string) => {
      if (retryCountRef.current < 1) {
        const nextSource = getFallbackSource();
        if (nextSource) {
          retryCountRef.current += 1;
          if (__DEV__) {
            console.log(
              usingProxyRef.current
                ? '[MealVideoPlayer] Direct TikTok CDN failed/slow, switching to stream proxy:'
                : '[MealVideoPlayer] Retrying video after error:',
              reason
            );
          }
          playerRef.current
            .replaceAsync(nextSource)
            .then(() => {
              if (isMountedRef.current && isActiveRef.current) {
                claimActivePlayer(playerRef.current);
              }
            })
            .catch(() => {
              setErrorState({ url: videoUrl, failed: true });
              if (reportedFailureRef.current !== videoUrl) {
                reportedFailureRef.current = videoUrl;
                onPlaybackFailedRef.current?.(videoUrl);
              }
            });
          return;
        }
      }

      if (__DEV__) {
        console.log('[MealVideoPlayer] Playback error:', reason);
      }
      setErrorState({ url: videoUrl, failed: true });
      if (reportedFailureRef.current !== videoUrl) {
        reportedFailureRef.current = videoUrl;
        onPlaybackFailedRef.current?.(videoUrl);
      }
    };

    const statusSub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'readyToPlay') {
        setErrorState({ url: videoUrl, failed: false });
        setReadyUrl(videoUrl);
        const dur = playerRef.current.duration || 0;
        if (dur > 0) {
          durationRef.current = dur;
          setDurationSec(dur);
        }
        if (isMountedRef.current && isActiveRef.current) {
          claimActivePlayer(playerRef.current);
        }
      } else if (status === 'error') {
        attemptRetryOrFail(error?.message || 'unknown error');
      }
    });

    const timeSub = player.addListener('timeUpdate', ({ currentTime }) => {
      if (isScrubbingRef.current) return;
      const dur = playerRef.current.duration || durationRef.current || 0;
      if (dur > 0) {
        if (dur !== durationRef.current) {
          durationRef.current = dur;
          setDurationSec(dur);
        }
        setCurrentSec(currentTime);
        setProgress(Math.max(0, Math.min(1, currentTime / dur)));
      }
    });

    return () => {
      statusSub.remove();
      timeSub.remove();
    };
  }, [player, videoUrl, videoSource, getFallbackSource]);

  // Stall watchdog: if direct TikTok CDN hasn't become ready in 8s (e.g. ISP throttle),
  // switch to the stream proxy through Render/Cloudflare, then fail gracefully if still stuck.
  useEffect(() => {
    if (!isActive || isReady || hasError || !videoSource) return;
    const timer = setTimeout(() => {
      if (playerRef.current.status !== 'readyToPlay' && isActiveRef.current) {
        if (retryCountRef.current < 1) {
          const nextSource = getFallbackSource();
          if (nextSource) {
            retryCountRef.current += 1;
            if (__DEV__) {
              console.log(
                usingProxyRef.current
                  ? '[MealVideoPlayer] Direct TikTok CDN stalled after 8s, switching to stream proxy...'
                  : '[MealVideoPlayer] Load timed out after 8s, retrying once...'
              );
            }
            playerRef.current
              .replaceAsync(nextSource)
              .then(() => {
                if (isActiveRef.current) {
                  playerRef.current.play();
                }
              })
              .catch(() => {
                setErrorState({ url: videoUrl, failed: true });
                if (reportedFailureRef.current !== videoUrl) {
                  reportedFailureRef.current = videoUrl;
                  onPlaybackFailedRef.current?.(videoUrl);
                }
              });
            return;
          }
        }
        setErrorState({ url: videoUrl, failed: true });
        if (reportedFailureRef.current !== videoUrl) {
          reportedFailureRef.current = videoUrl;
          onPlaybackFailedRef.current?.(videoUrl);
        }
      }
    }, 8000);
    return () => clearTimeout(timer);
  }, [isActive, isReady, hasError, videoUrl, videoSource, getFallbackSource]);

  const handleManualRetry = (e: any) => {
    e?.stopPropagation?.();
    const retrySource =
      isDirectTikTokCdnUrl(videoUrl)
        ? buildVideoSource(buildStreamProxyUrl(videoUrl))
        : videoSource;
    if (!retrySource) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    retryCountRef.current = 0;
    usingProxyRef.current = isDirectTikTokCdnUrl(videoUrl);
    reportedFailureRef.current = '';
    setErrorState({ url: videoUrl, failed: false });
    playerRef.current
      .replaceAsync(retrySource)
      .then(() => {
        if (isMountedRef.current && isActiveRef.current) {
          claimActivePlayer(playerRef.current);
        }
      })
      .catch(() => {
        setErrorState({ url: videoUrl, failed: true });
        onPlaybackFailedRef.current?.(videoUrl);
      });
  };

  // Keep play/pause, playback speed, time updates, and audio ducking synced cleanly
  useEffect(() => {
    const effectiveMuted =
      ducked || (typeof externalMuted === 'boolean' ? externalMuted : isMuted);
    playerRef.current.muted = effectiveMuted;
    playerRef.current.playbackRate = playbackSpeed;
    playerRef.current.timeUpdateEventInterval = showScrubber && isActive ? 0.25 : 0;
    if (isActive) {
      claimActivePlayer(playerRef.current);
    } else {
      releaseActivePlayer(playerRef.current);
    }
  }, [isActive, ducked, externalMuted, isMuted, playbackSpeed, showScrubber]);

  const scrubToRatio = (locationX: number) => {
    const width = Math.max(1, trackWidthRef.current);
    const ratio = Math.max(0, Math.min(1, locationX / width));
    const dur = durationRef.current || playerRef.current.duration || 0;
    setProgress(ratio);
    if (dur > 0) {
      setCurrentSec(ratio * dur);
    }
    return { ratio, dur };
  };

  const scrubPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => showScrubber && durationRef.current > 0,
        onMoveShouldSetPanResponder: () => showScrubber && durationRef.current > 0,
        onPanResponderGrant: (evt) => {
          isScrubbingRef.current = true;
          setIsScrubbing(true);
          Haptics.selectionAsync().catch(() => {});
          scrubToRatio(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => {
          scrubToRatio(evt.nativeEvent.locationX);
        },
        onPanResponderRelease: (evt) => {
          const { ratio, dur } = scrubToRatio(evt.nativeEvent.locationX);
          if (dur > 0) {
            try {
              playerRef.current.currentTime = ratio * dur;
            } catch {}
          }
          isScrubbingRef.current = false;
          setIsScrubbing(false);
        },
        onPanResponderTerminate: () => {
          isScrubbingRef.current = false;
          setIsScrubbing(false);
        },
      }),
    [showScrubber]
  );

  const toggleSound = (e: any) => {
    e?.stopPropagation?.();
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setIsMuted((prev) => {
      const next = !prev;
      playerRef.current.muted = next;
      return next;
    });
  };

  const openCreatorTikTok = (e: any) => {
    e?.stopPropagation?.();
    const handle = creator?.unique_id?.replace(/^@/, '').trim();
    if (!handle) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    const isNumericTikTokId = videoId && /^\d{10,}$/.test(videoId);
    const targetUrl = isNumericTikTokId
      ? `https://www.tiktok.com/@${encodeURIComponent(handle)}/video/${videoId}`
      : `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    Linking.openURL(targetUrl).catch(() => {});
  };

  return (
    <View style={[styles.container, style]}>
      {!minimalChrome ? (
        <MamaPlatePlaceholder variant="dark" iconSize={220} />
      ) : null}
      {MealImageService.isValidImageUrl(posterUrl) ? (
        <Image
          source={{ uri: posterUrl.trim() }}
          style={styles.fill}
          resizeMode="cover"
        />
      ) : null}

      {!hasError ? (
        <VideoView
          style={styles.fill}
          player={player}
          nativeControls={false}
          contentFit="cover"
          surfaceType="textureView"
          useExoShutter={false}
          playsInline
          pointerEvents="none"
        />
      ) : (
        <TouchableOpacity
          style={styles.retryChipWrap}
          onPress={handleManualRetry}
          activeOpacity={0.85}
          accessibilityLabel="Retry loading video"
        >
          <View style={styles.retryChip}>
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.retryChipText}>Tap to retry video</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Live subtle buffering line while clip is loading */}
      {isActive && !isReady && !hasError && showScrubber ? (
        <View
          style={[styles.bufferingLineWrap, { bottom: scrubberBottom + 6 }]}
          pointerEvents="none"
        >
          <Animated.View style={[styles.bufferingLineFill, { opacity: bufferPulse }]} />
        </View>
      ) : null}

      {/* Razor-thin scrubbable progress bar (shows timestamp only while dragging!) */}
      {showScrubber && !hasError && durationSec > 0 ? (
        <View
          style={[styles.scrubberHitArea, { bottom: scrubberBottom }]}
          onLayout={(e) => {
            trackWidthRef.current = e.nativeEvent.layout.width || 1;
          }}
          {...scrubPanResponder.panHandlers}
        >
          {isScrubbing ? (
            <View style={styles.scrubTimePill} pointerEvents="none">
              <Text style={styles.scrubTimeText}>
                {formatSeconds(currentSec)} / {formatSeconds(durationSec)}
              </Text>
            </View>
          ) : null}

          <View style={[styles.scrubTrack, isScrubbing && styles.scrubTrackActive]}>
            <View
              style={[
                styles.scrubFill,
                { width: `${Math.max(0, Math.min(100, progress * 100))}%` },
              ]}
            />
            {isScrubbing ? (
              <View
                style={[
                  styles.scrubKnob,
                  { left: `${Math.max(0, Math.min(98, progress * 100))}%` },
                ]}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {!hasError && !minimalChrome ? (
        <TouchableOpacity
          style={[styles.soundPill, { top: soundPillTop }]}
          onPress={toggleSound}
          activeOpacity={0.8}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name={isMuted ? 'volume-mute' : 'volume-high'}
            size={14}
            color="#FFFFFF"
          />
          <Text style={styles.soundPillText}>{isMuted ? 'Sound off' : 'Sound on'}</Text>
        </TouchableOpacity>
      ) : null}

      {!hasError && !minimalChrome && creator?.unique_id ? (
        <TouchableOpacity
          style={[styles.creatorPill, { bottom: creatorPillBottom }]}
          onPress={openCreatorTikTok}
          activeOpacity={0.8}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="link"
          accessibilityLabel={`Watch original video by @${creator.unique_id} on TikTok`}
        >
          <Ionicons name="logo-tiktok" size={11} color="#FFFFFF" />
          <Text style={styles.creatorText} numberOfLines={1}>
            @{creator.unique_id}
          </Text>
          <Ionicons name="open-outline" size={11} color="rgba(226, 232, 240, 0.85)" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    backgroundColor: '#111310',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  scrubberHitArea: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 28,
    justifyContent: 'flex-end',
    paddingBottom: 6,
    zIndex: 32,
  },
  bufferingLineWrap: {
    position: 'absolute',
    left: 18,
    right: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
    zIndex: 31,
  },
  bufferingLineFill: {
    height: '100%',
    width: '100%',
    backgroundColor: '#D9E5C3',
    borderRadius: 2,
  },
  scrubTimePill: {
    alignSelf: 'center',
    marginBottom: 10,
    backgroundColor: 'rgba(14, 17, 13, 0.86)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  scrubTimeText: {
    color: '#FFFCF7',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scrubTrack: {
    height: 2.5,
    width: '100%',
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    justifyContent: 'center',
  },
  scrubTrackActive: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  scrubFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#FFFCF7',
  },
  scrubKnob: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFCF7',
    marginLeft: -6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 3,
  },
  soundPill: {
    position: 'absolute',
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    zIndex: 20,
  },
  soundPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  creatorPill: {
    position: 'absolute',
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.76)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    maxWidth: 175,
    zIndex: 20,
  },
  creatorText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#E2E8F0',
    flexShrink: 1,
  },
  retryChipWrap: {
    position: 'absolute',
    alignSelf: 'center',
    top: '44%',
    zIndex: 30,
  },
  retryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(18, 21, 17, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  retryChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
