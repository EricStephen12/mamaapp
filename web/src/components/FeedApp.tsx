'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  EyeOff,
  Heart,
  Home,
  Lock,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  ScanLine,
  Send,
  Share2,
  Smartphone,
  Timer,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildPrefsForCountry,
  detectBrowserCountry,
  formatLocalMealCost,
  getCountryById,
  isMealCompliantWithPrefs,
} from '@/lib/countries';
import {
  pickOneRandomPlaceholder,
  VERIFIED_FOOD_PLACEHOLDERS,
} from '@/lib/placeholders';
import type {
  GoalId,
  GoalOption,
  KitchenPassPrefs,
  MamaClientAction,
  MealItem,
  MealPeriod,
  PlateLog,
  SessionUser,
  VisionScanResult,
} from '@/lib/types';
import { AuthOnboardingModal, type AuthOverlayStep } from './AuthOnboardingModal';
import { CelebrationModal } from './CelebrationModal';
import { FeedTourOverlay, type WebTourStepId } from './FeedTourOverlay';
import { MamaMascot } from './MamaMascot';
import { MamaPaywallModal } from './MamaPaywallModal';
import { ProfileDrawerContent } from './ProfileDrawerContent';
import { RollRevealModal } from './RollRevealModal';
import { VisionScanModal } from './VisionScanModal';
import styles from './FeedApp.module.css';

interface FeedAppProps {
  goals: GoalOption[];
  initialGoal: GoalId;
  initialCountry: string;
  initialMeals: MealItem[];
  initialDishId?: string;
  initialUser: SessionUser | null;
}

interface StoredState {
  goal: GoalId;
  muted: boolean;
  prefs: KitchenPassPrefs;
  countryCustomized?: boolean;
  seenTitles: string[];
  hasCompletedTour: boolean;
  savedMeals: { key: string; meal: MealItem; goalLabel: string }[];
  plateHistory: PlateLog[];
  dailyUsage: { dateKey: string; chats: number; scans: number };
}

interface LiveVideoData {
  id?: string;
  streamUrl: string;
  coverUrl: string;
  author: string;
}

const STORAGE_KEY = 'mama_next_web_v2';
const LEGACY_KEY = 'mama_next_web_v1';
const FREE_DAILY_CHATS = 5;
const FREE_DAILY_SCANS = 2;
const TOUR_STEPS: WebTourStepId[] = ['swipe', 'goal', 'scan', 'pick', 'recipe'];

const PERIOD_OPTIONS: { id: MealPeriod; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'morning', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'late_night', label: 'Late Night' },
];

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function scaleAmount(amount: string, portions: 1 | 2): string {
  if (portions === 1 || !amount) return amount;
  if (/^1\/2\b/.test(amount.trim())) return amount.replace(/^1\/2/, '1');
  if (/^1\/4\b/.test(amount.trim())) return amount.replace(/^1\/4/, '1/2');
  return amount.replace(/(\d+(?:\.\d+)?)/, (m) => {
    const val = parseFloat(m);
    if (Number.isNaN(val)) return m;
    const doubled = val * 2;
    return Number.isInteger(doubled) ? String(doubled) : doubled.toFixed(1);
  });
}

function extractStepMinutes(text: string): number | null {
  const match = text.match(/(\d+)(?:\s*(?:-|to)\s*\d+)?\s*(?:min|mins|minute|minutes)\b/i);
  if (!match) return null;
  const mins = parseInt(match[1], 10);
  return Number.isFinite(mins) && mins >= 1 && mins <= 180 ? mins : null;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function FeedApp({
  goals,
  initialGoal,
  initialCountry,
  initialMeals,
  initialDishId,
  initialUser,
}: FeedAppProps) {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const echoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSendingRef = useRef(false);
  const activeIndexRef = useRef(0);

  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [goal, setGoal] = useState<GoalId>(initialGoal);
  const [period, setPeriod] = useState<MealPeriod>('all');
  const [prefs, setPrefs] = useState<KitchenPassPrefs>(() =>
    buildPrefsForCountry(initialCountry)
  );
  const [countryCustomized, setCountryCustomized] = useState(false);
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rawMeals, setRawMeals] = useState<MealItem[]>(initialMeals);
  const [activeIndex, setActiveIndex] = useState(() => {
    if (!initialDishId) return 0;
    const found = initialMeals.findIndex((m) => m.id === initialDishId);
    return found >= 0 ? found : 0;
  });

  const [pausedIdx, setPausedIdx] = useState<number | null>(null);
  const [isSpeed2x, setIsSpeed2x] = useState(false);
  const [burstIdx, setBurstIdx] = useState<number | null>(null);
  const [bufferingIdx, setBufferingIdx] = useState<Record<number, boolean>>({});
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [mamaHappy, setMamaHappy] = useState(false);
  const [mamaEcho, setMamaEcho] = useState<string | null>(null);
  const [undoDroppedTitle, setUndoDroppedTitle] = useState<string | null>(null);
  const lastTapRef = useRef<{ idx: number; ts: number }>({ idx: -1, ts: 0 });

  const [muted, setMuted] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [authModalStep, setAuthModalStep] = useState<AuthOverlayStep | null>(null);

  // Tour guide state (-1 = completed/inactive, 0..4 = active step)
  const [tourIdx, setTourIdx] = useState<number>(-1);

  // Modals & Drawers
  const [scanOpen, setScanOpen] = useState(false);
  const [pickCandidate, setPickCandidate] = useState<MealItem | null>(null);
  const [celebration, setCelebration] = useState<{
    dishTitle: string;
    beforePct: number;
    afterPct: number;
  } | null>(null);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);

  const [portions, setPortions] = useState<1 | 2>(1);
  const [checkedIngs, setCheckedIngs] = useState<string[]>([]);
  const [stepTimer, setStepTimer] = useState<{
    stepIdx: number;
    remaining: number;
    running: boolean;
  } | null>(null);

  const [savedMeals, setSavedMeals] = useState<StoredState['savedMeals']>([]);
  const [plateHistory, setPlateHistory] = useState<PlateLog[]>([]);
  const [dailyUsage, setDailyUsage] = useState<{ dateKey: string; chats: number; scans: number }>({
    dateKey: todayKey(),
    chats: 0,
    scans: 0,
  });

  const [liveVideos, setLiveVideos] = useState<Record<string, LiveVideoData[]>>({});
  const [videoChoiceIdx, setVideoChoiceIdx] = useState<Record<string, number>>({});
  const fetchedVideoKeysRef = useRef<Record<string, boolean>>({});

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<
    null | 'recipe' | 'calendar' | 'mama' | 'share' | 'saved' | 'profile'
  >(null);
  const [sheetMeal, setSheetMeal] = useState<MealItem | null>(null);
  const [selectedCalDate, setSelectedCalDate] = useState(todayKey());
  const [calMonthOffset, setCalMonthOffset] = useState(0);

  const [mamaThread, setMamaThread] = useState<{ role: 'mama' | 'user'; text: string }[]>([]);
  const [mamaQuickReplies, setMamaQuickReplies] = useState<string[]>([
    'Swap an ingredient',
    'Pick one for me',
    'How does this fit my goal?',
  ]);
  const [mamaInput, setMamaInput] = useState('');
  const [mamaBusy, setMamaBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState('');

  // Filter meals by dietary restrictions & hidden dishes (fallback to rawMeals if over-filtered)
  const meals = useMemo(() => {
    const compliant = rawMeals.filter((m) => isMealCompliantWithPrefs(m, prefs));
    return compliant.length > 0 ? compliant : rawMeals;
  }, [rawMeals, prefs]);

  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, meals.length - 1)));
  activeIndexRef.current = safeIndex;
  const activeMeal = meals[safeIndex] || meals[0] || null;
  const goalObj = goals.find((g) => g.id === goal) || goals[0];
  const goalLabel = goalObj?.label ?? 'Daily Energy';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2300);
  }, []);

  const flashEcho = useCallback((msg: string, undoDish?: string) => {
    setMamaEcho(msg);
    setUndoDroppedTitle(undoDish || null);
    if (echoTimerRef.current) clearTimeout(echoTimerRef.current);
    echoTimerRef.current = setTimeout(() => {
      setMamaEcho(null);
      setUndoDroppedTitle(null);
    }, 4400);
  }, []);

  const advanceTourIf = useCallback((expected: WebTourStepId) => {
    setTourIdx((cur) => {
      if (cur < 0 || TOUR_STEPS[cur] !== expected) return cur;
      const next = cur + 1;
      return next >= TOUR_STEPS.length ? -1 : next;
    });
  }, []);

  // Hydrate persisted state + auto-detect visitor country + pull fresh live OpenRouter AI meals
  useEffect(() => {
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
      let completedTour = false;
      let loadedSeen: string[] = [];
      let effectivePrefs = buildPrefsForCountry(detectBrowserCountry(initialCountry));
      let hasExplicitCountry = false;

      try {
        const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredState> & {
            chatUsage?: { dateKey: string; count: number };
          };
          if (typeof parsed.muted === 'boolean') setMuted(parsed.muted);
          hasExplicitCountry = Boolean(parsed.countryCustomized);
          if (parsed.prefs && typeof parsed.prefs === 'object') {
            if (hasExplicitCountry) {
              effectivePrefs = { ...effectivePrefs, ...parsed.prefs };
            } else {
              // Keep non-country taste settings (diet, hidden dishes, Pro) while auto-matching real geo country
              effectivePrefs = {
                ...effectivePrefs,
                cookingGear: parsed.prefs.cookingGear || effectivePrefs.cookingGear,
                timeLimitMinutes:
                  parsed.prefs.timeLimitMinutes || effectivePrefs.timeLimitMinutes,
                dietaryRestrictions:
                  parsed.prefs.dietaryRestrictions || effectivePrefs.dietaryRestrictions,
                neverShowDishes:
                  parsed.prefs.neverShowDishes || effectivePrefs.neverShowDishes,
                isPro: Boolean(parsed.prefs.isPro),
              };
            }
          }
          if (Array.isArray(parsed.seenTitles)) {
            loadedSeen = parsed.seenTitles.slice(-40);
            setSeenTitles(loadedSeen);
          }
          if (Array.isArray(parsed.savedMeals)) setSavedMeals(parsed.savedMeals.slice(-80));
          if (Array.isArray(parsed.plateHistory)) setPlateHistory(parsed.plateHistory.slice(-260));
          if (parsed.dailyUsage && parsed.dailyUsage.dateKey === todayKey()) {
            setDailyUsage(parsed.dailyUsage);
          } else if (parsed.chatUsage && parsed.chatUsage.dateKey === todayKey()) {
            setDailyUsage({ dateKey: todayKey(), chats: parsed.chatUsage.count || 0, scans: 0 });
          }
          completedTour = Boolean(parsed.hasCompletedTour);
        }
      } catch {
        // ignore storage errors
      }

      setPrefs(effectivePrefs);
      setCountryCustomized(hasExplicitCountry);

      if (!completedTour && !initialDishId) {
        setTourIdx(0);
      }

      // Immediate rotation of SSR starter list so previously seen titles sink to the bottom
      if (!initialDishId && loadedSeen.length > 0) {
        setRawMeals((prev) => {
          if (prev.length <= 1) return prev;
          const seenSet = new Set(loadedSeen.map((s) => s.toLowerCase()));
          const unseen = prev.filter((m) => !seenSet.has(m.title.toLowerCase()));
          const seen = prev.filter((m) => seenSet.has(m.title.toLowerCase()));
          return unseen.length > 0 ? [...unseen, ...seen] : prev;
        });
      }

      setHydrated(true);

      // Hydrate fresh live OpenRouter AI meals tailored to visitor's country & goal on every fresh open
      if (!initialDishId) {
        const qs = new URLSearchParams({
          goal: initialGoal,
          period: 'all',
          country: effectivePrefs.country,
          cuisine: effectivePrefs.cuisineAnchor,
          diet: (effectivePrefs.dietaryRestrictions || []).join(','),
          exclude: loadedSeen.slice(-24).join('|'),
        });
        fetch(`/api/feed?${qs.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((json: { meals?: MealItem[]; liveCount?: number } | null) => {
            if (cancelled || !Array.isArray(json?.meals) || json.meals.length === 0) return;
            const freshMeals = json.meals;
            setRawMeals((prev) => {
              // If user hasn't scrolled past card 0 (or browser timezone detected a new country), show fresh AI deck right from card 0
              if (
                activeIndexRef.current === 0 &&
                (effectivePrefs.country !== initialCountry || (json.liveCount || 0) > 0)
              ) {
                return freshMeals;
              }
              // If user already scrolled down, preserve watched cards up to current index and place fresh AI cards right next
              const head = prev.slice(0, activeIndexRef.current + 1);
              const headTitles = new Set(head.map((m) => m.title.toLowerCase()));
              const tail = freshMeals.filter((m) => !headTitles.has(m.title.toLowerCase()));
              return [...head, ...tail];
            });
          })
          .catch(() => {});
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [initialCountry, initialDishId, initialGoal]);

  // Persist changes locally
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredState = {
        goal,
        muted,
        prefs,
        countryCustomized,
        seenTitles,
        hasCompletedTour: tourIdx === -1,
        savedMeals,
        plateHistory,
        dailyUsage,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [
    hydrated,
    goal,
    muted,
    prefs,
    countryCustomized,
    seenTitles,
    tourIdx,
    savedMeals,
    plateHistory,
    dailyUsage,
  ]);

  // Cloud sync pull when signed in
  useEffect(() => {
    if (!user) return;
    fetch('/api/sync/preferences')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            signedIn?: boolean;
            user?: {
              country?: string;
              currencyCode?: string;
              currencySymbol?: string;
              weeklyBudget?: number;
              tasteProfile?: {
                cookingGear?: string;
                timeLimitMinutes?: number;
                cuisineAnchor?: string;
                dietaryRestrictions?: string[];
              };
            };
          } | null
        ) => {
          const u = data?.user;
          if (!data?.signedIn || !u) return;
          if (u.country) setCountryCustomized(true);
          setPrefs((prev) => ({
            ...prev,
            ...(u.country ? { country: u.country } : {}),
            ...(u.currencyCode ? { currencyCode: u.currencyCode } : {}),
            ...(u.currencySymbol ? { currencySymbol: u.currencySymbol } : {}),
            ...(typeof u.weeklyBudget === 'number' && u.weeklyBudget > 0
              ? { weeklyBudget: u.weeklyBudget }
              : {}),
            ...(u.tasteProfile?.cuisineAnchor === 'african_caribbean' ||
            u.tasteProfile?.cuisineAnchor === 'weeknight_comfort' ||
            u.tasteProfile?.cuisineAnchor === 'global'
              ? { cuisineAnchor: u.tasteProfile.cuisineAnchor }
              : {}),
            ...(u.tasteProfile?.dietaryRestrictions?.length
              ? { dietaryRestrictions: u.tasteProfile.dietaryRestrictions }
              : {}),
          }));
        }
      )
      .catch(() => {});

    fetch('/api/sync/saved-meals')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            meals?: Array<{
              mealId?: string;
              id?: string;
              title?: string;
              cookTime?: string;
              imageUrl?: string;
              recipeSteps?: string[];
              ingredients?: [string, string][];
            }>;
          } | null
        ) => {
          if (!Array.isArray(data?.meals) || !data.meals.length) return;
          setSavedMeals((prev) => {
            const existingTitles = new Set(prev.map((p) => p.meal.title.toLowerCase()));
            const merged = [...prev];
            for (const sm of data.meals!) {
              if (!sm.title || existingTitles.has(sm.title.toLowerCase())) continue;
              const id = sm.mealId || sm.id || `cloud-${sm.title}`;
              merged.push({
                key: `${id}::cloud`,
                goalLabel: 'Synced',
                meal: {
                  id,
                  title: sm.title,
                  tag: sm.cookTime || '15 min',
                  time: parseInt(sm.cookTime || '15', 10) || 15,
                  estCostUsd: 2.5,
                  timeOfDay: 'dinner',
                  video: '',
                  poster: sm.imageUrl || pickOneRandomPlaceholder(),
                  author: '',
                  ingredients: Array.isArray(sm.ingredients)
                    ? sm.ingredients
                    : [['Ingredients', '1 serving']],
                  steps: Array.isArray(sm.recipeSteps) && sm.recipeSteps.length
                    ? sm.recipeSteps
                    : ['Cook gently until tender.'],
                },
              });
            }
            return merged;
          });
        }
      )
      .catch(() => {});
  }, [user]);

  // Track seen dish as user watches
  useEffect(() => {
    if (!hydrated || !activeMeal) return;
    const title = activeMeal.title;
    const raf = requestAnimationFrame(() => {
      setSeenTitles((prev) => {
        const lower = title.toLowerCase();
        if (prev[prev.length - 1]?.toLowerCase() === lower) return prev;
        const filtered = prev.filter((t) => t.toLowerCase() !== lower);
        return [...filtered, title].slice(-40);
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [hydrated, activeMeal]);

  // Jump straight to deep-linked dish on first paint
  useEffect(() => {
    if (!initialDishId || !scrollerRef.current) return;
    const found = initialMeals.findIndex((m) => m.id === initialDishId);
    if (found > 0) {
      const target = scrollerRef.current.children[found] as HTMLElement | undefined;
      if (target) scrollerRef.current.scrollTop = target.offsetTop;
    }
  }, [initialDishId, initialMeals]);

  // Sync active video playback, mute, audio ducking, and 2x speed
  const isModalBlockingVideo = Boolean(scanOpen || pickCandidate || celebration || paywallReason);
  const isAudioDucked = activeSheet === 'mama';

  useEffect(() => {
    videoRefs.current.forEach((vid, idx) => {
      if (!vid) return;
      vid.defaultMuted = true;
      vid.muted = muted;
      vid.volume = isAudioDucked ? 0.22 : 1.0;
      vid.playbackRate = idx === safeIndex && isSpeed2x ? 2.0 : 1.0;
      if (idx === safeIndex && pausedIdx !== idx && !isModalBlockingVideo) {
        const p = vid.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!muted) {
              vid.muted = true;
              vid.play().catch(() => {});
            }
          });
        }
      } else {
        vid.pause();
      }
    });
  }, [safeIndex, muted, pausedIdx, meals, liveVideos, isModalBlockingVideo, isAudioDucked, isSpeed2x]);

  // Live countdown timer inside Recipe drawer
  useEffect(() => {
    if (!stepTimer?.running || stepTimer.remaining <= 0) return;
    const id = setInterval(() => {
      setStepTimer((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remaining <= 1) {
          showToast('Step timer done!');
          return { ...prev, remaining: 0, running: false };
        }
        return { ...prev, remaining: prev.remaining - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stepTimer?.running, stepTimer?.remaining, showToast]);

  // Lazily fetch live TikTok clip + alternates via /api/video
  useEffect(() => {
    meals.forEach((meal, i) => {
      const cacheKey = `${meal.id}::${goal}`;
      if (fetchedVideoKeysRef.current[cacheKey]) return;
      if (meal.video && Math.abs(i - safeIndex) > 1) return;
      fetchedVideoKeysRef.current[cacheKey] = true;

      fetch('/api/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dish: meal.title, goal }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            json: {
              success?: boolean;
              video?: LiveVideoData;
              alternates?: LiveVideoData[];
            } | null
          ) => {
            if (json?.success && json.video?.streamUrl) {
              setLiveVideos((prev) => ({
                ...prev,
                [cacheKey]: [
                  json.video!,
                  ...(Array.isArray(json.alternates) ? json.alternates : []),
                ],
              }));
            }
          }
        )
        .catch(() => {});
    });
  }, [meals, goal, safeIndex]);

  const getDatePct = useCallback(
    (dateKey: string) => {
      const sum = plateHistory.reduce(
        (acc, p) => (p.dateKey === dateKey ? acc + (Number(p.goalDelta) || 34) : acc),
        0
      );
      return Math.min(100, sum);
    },
    [plateHistory]
  );

  const getStreak = useCallback(() => {
    const logged = new Set(plateHistory.map((p) => p.dateKey));
    const cur = new Date();
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    if (!logged.has(fmt(cur))) {
      cur.setDate(cur.getDate() - 1);
      if (!logged.has(fmt(cur))) return 0;
    }
    let s = 0;
    while (logged.has(fmt(cur))) {
      s += 1;
      cur.setDate(cur.getDate() - 1);
    }
    return s;
  }, [plateHistory]);

  const todayPct = getDatePct(todayKey());
  const streak = getStreak();

  const loadFeed = useCallback(
    async (
      nextGoal: GoalId,
      nextPeriod: MealPeriod,
      opts?: { prefsOverride?: KitchenPassPrefs; extraExclude?: string[]; silentEcho?: boolean }
    ) => {
      const activePrefs = opts?.prefsOverride || prefs;
      const excludePool = Array.from(
        new Set([...(opts?.extraExclude || []), ...seenTitles])
      ).slice(-26);
      setGoal(nextGoal);
      setPeriod(nextPeriod);
      setPopoverOpen(false);
      setPausedIdx(null);
      setFeedLoading(true);
      advanceTourIf('goal');
      try {
        const qs = new URLSearchParams({
          goal: nextGoal,
          period: nextPeriod,
          country: activePrefs.country,
          cuisine: activePrefs.cuisineAnchor,
          diet: (activePrefs.dietaryRestrictions || []).join(','),
          exclude: excludePool.join('|'),
        });
        const res = await fetch(`/api/feed?${qs.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as { meals?: MealItem[]; liveCount?: number };
        if (Array.isArray(json.meals) && json.meals.length > 0) {
          setRawMeals(json.meals);
          setActiveIndex(0);
          if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
          if (!opts?.silentEcho) {
            const nextLabel = goals.find((g) => g.id === nextGoal)?.label ?? '';
            const periodLbl = PERIOD_OPTIONS.find((p) => p.id === nextPeriod)?.label ?? 'All';
            flashEcho(
              nextPeriod === 'all'
                ? `Tuned to ${nextLabel}`
                : `${nextLabel} · ${periodLbl}`
            );
          }
        }
      } catch {
        showToast('Could not refresh feed');
      } finally {
        setFeedLoading(false);
      }
    },
    [prefs, seenTitles, goals, showToast, flashEcho, advanceTourIf]
  );

  const updatePrefs = useCallback(
    (patch: Partial<KitchenPassPrefs>) => {
      if (patch.country !== undefined) {
        setCountryCustomized(true);
      }
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        if (user) {
          const c = getCountryById(next.country);
          fetch('/api/sync/preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              country: c.id,
              countryName: c.name,
              currencyCode: c.currencyCode,
              currencySymbol: c.currencySymbol,
              weeklyBudget: next.weeklyBudget,
              cookingGear: next.cookingGear,
              timeLimitMinutes: next.timeLimitMinutes,
              cuisineAnchor: next.cuisineAnchor,
              dietaryRestrictions: next.dietaryRestrictions,
            }),
          }).catch(() => {});
        }
        const shouldReloadFeed =
          (patch.country && patch.country !== prev.country) ||
          (patch.cuisineAnchor && patch.cuisineAnchor !== prev.cuisineAnchor);
        if (shouldReloadFeed) {
          setTimeout(() => {
            void loadFeed(goal, period, { prefsOverride: next });
          }, 0);
        }
        return next;
      });
    },
    [user, goal, period, loadFeed]
  );

  const loadMoreMeal = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch('/api/feed/more', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal,
          period,
          country: prefs.country,
          cuisineAnchor: prefs.cuisineAnchor,
          dietaryRestrictions: prefs.dietaryRestrictions,
          seenTitles: Array.from(
            new Set([...seenTitles, ...rawMeals.map((m) => m.title)])
          ).slice(-36),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        meal?: MealItem | null;
        extraMeals?: MealItem[];
      };
      if (json.success && json.meal) {
        const incoming = [
          json.meal,
          ...(Array.isArray(json.extraMeals) ? json.extraMeals : []),
        ];
        setRawMeals((prev) => {
          const existing = new Set(prev.map((p) => p.title.toLowerCase()));
          const additions = incoming.filter((m) => {
            const k = m.title.toLowerCase();
            if (existing.has(k)) return false;
            existing.add(k);
            return true;
          });
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }
    } catch {
      // silent
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, goal, period, prefs, seenTitles, rawMeals]);

  useEffect(() => {
    if (meals.length > 0 && safeIndex >= meals.length - 1) {
      const raf = requestAnimationFrame(() => {
        void loadMoreMeal();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [safeIndex, meals.length, loadMoreMeal]);

  const stepSlide = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(meals.length - 1, safeIndex + delta));
      if (next === safeIndex) return;
      setActiveIndex(next);
      setPausedIdx(null);
      advanceTourIf('swipe');
      const target = scrollerRef.current?.children[next] as HTMLElement | undefined;
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [safeIndex, meals.length, advanceTourIf]
  );

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setActiveSheet(null);
        setAuthModalStep(null);
        setScanOpen(false);
        setPickCandidate(null);
        setCelebration(null);
        setPaywallReason(null);
        setPopoverOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        authModalStep ||
        scanOpen ||
        pickCandidate ||
        celebration ||
        paywallReason
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        stepSlide(1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        stepSlide(-1);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalStep, scanOpen, pickCandidate, celebration, paywallReason, stepSlide]);

  function handleScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    const h = el.clientHeight || 1;
    const next = Math.max(0, Math.min(meals.length - 1, Math.round(el.scrollTop / h)));
    if (next !== safeIndex) {
      setActiveIndex(next);
      setPausedIdx(null);
      advanceTourIf('swipe');
    }
  }

  function toggleSave(meal: MealItem) {
    const key = `${meal.id}::${goal}`;
    const exists = savedMeals.some((s) => s.key === key);
    if (exists) {
      setSavedMeals((prev) => prev.filter((s) => s.key !== key));
      showToast('Removed from Saved');
      if (user) {
        fetch(`/api/sync/saved-meals?id=${encodeURIComponent(meal.id)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }
    } else {
      setSavedMeals((prev) => [...prev, { key, meal, goalLabel }]);
      showToast('Saved');
      setMamaHappy(true);
      setTimeout(() => setMamaHappy(false), 1800);
      if (user) {
        fetch('/api/sync/saved-meals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mealId: meal.id,
            title: meal.title,
            cookTime: `${meal.time} min`,
            cost: formatLocalMealCost(meal.estCostUsd, prefs.country),
            costNumeric: meal.estCostUsd,
            imageUrl: meal.poster,
            recipeSteps: meal.steps,
            ingredients: meal.ingredients,
          }),
        }).catch(() => {});
      }
    }
  }

  function hideDish(meal: MealItem) {
    updatePrefs({
      neverShowDishes: Array.from(new Set([...prefs.neverShowDishes, meal.title])),
    });
    setActiveSheet((cur) => (cur === 'recipe' ? null : cur));
    flashEcho(`Hidden ${meal.title}`, meal.title);
    if (user) {
      fetch('/api/sync/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dishId: meal.id,
          dishTitle: meal.title,
          action: 'passed',
          passReason: 'hidden_on_web',
        }),
      }).catch(() => {});
    }
  }

  function recordPlateAndCelebrate(dishName: string, verdictTag: string, delta: number, mealId?: string) {
    const beforePct = getDatePct(todayKey());
    const afterPct = Math.min(100, beforePct + delta);
    setPlateHistory((prev) => [
      ...prev,
      {
        id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        dishName,
        verdictTag,
        goalDelta: delta,
        dateKey: todayKey(),
      },
    ]);
    setMamaHappy(true);
    setTimeout(() => setMamaHappy(false), 2400);
    setActiveSheet(null);
    setCelebration({ dishTitle: dishName, beforePct, afterPct });
    if (user) {
      fetch('/api/sync/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dishId: mealId || `log-${Date.now()}`,
          dishTitle: dishName,
          action: 'cooked',
        }),
      }).catch(() => {});
    }
  }

  function openPickDice() {
    advanceTourIf('pick');
    if (!meals.length) return;
    const pool = meals.length > 1 ? meals.filter((_, i) => i !== safeIndex) : meals;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || meals[0];
    setPickCandidate(chosen);
    void loadMoreMeal();
  }

  function openScanModal() {
    advanceTourIf('scan');
    const cur = dailyUsage.dateKey === todayKey() ? dailyUsage : { dateKey: todayKey(), chats: 0, scans: 0 };
    if (!prefs.isPro && cur.scans >= FREE_DAILY_SCANS) {
      setPaywallReason(
        "You've used today's 2 free scans. Upgrade to Mama Dish Pro for unlimited plate & fridge scans."
      );
      return;
    }
    setScanOpen(true);
  }

  function openRecipeFor(meal: MealItem) {
    advanceTourIf('recipe');
    setSheetMeal(meal);
    setPortions(1);
    setCheckedIngs([]);
    setStepTimer(null);
    setActiveSheet('recipe');
  }

  const executeMamaActions = useCallback(
    (actions: MamaClientAction[]) => {
      if (!Array.isArray(actions)) return;
      for (const act of actions) {
        if (!act || typeof act !== 'object') continue;
        try {
          if (act.type === 'SWIPE_NEXT') stepSlide(1);
          else if (act.type === 'SWIPE_PREV') stepSlide(-1);
          else if (act.type === 'DROP_DISH' && activeMeal) hideDish(activeMeal);
          else if (act.type === 'OPEN_RECIPE' && activeMeal) openRecipeFor(activeMeal);
          else if (act.type === 'SAVE_DISH' && activeMeal) toggleSave(activeMeal);
          else if (act.type === 'PICK_RANDOM') openPickDice();
          else if (
            act.type === 'SET_GOAL' &&
            typeof act.goal === 'string' &&
            goals.some((g) => g.id === act.goal)
          ) {
            void loadFeed(act.goal, period);
          } else if (
            act.type === 'STEER_FEED' &&
            typeof act.query === 'string' &&
            act.query.trim()
          ) {
            const q = act.query.trim().toLowerCase();
            setRawMeals((prev) => {
              const matching = prev.filter((m) =>
                `${m.title} ${m.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase().includes(q)
              );
              const rest = prev.filter((m) => !matching.includes(m));
              return matching.length ? [...matching, ...rest] : prev;
            });
            setActiveIndex(0);
            if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
          }
        } catch {
          // Ignore malformed single action from live LLM output
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeMeal, goals, period, stepSlide, loadFeed]
  );

  function openMama(meal: MealItem | null, autoPrompt?: string) {
    const target = meal || activeMeal;
    setSheetMeal(target);
    setMamaThread([
      {
        role: 'mama',
        text: target
          ? `Looking at ${target.title} — ask for a swap, say "pick for me", or ask how it fits ${goalLabel}.`
          : `How can I help with ${goalLabel} today?`,
      },
    ]);
    setActiveSheet('mama');
    if (autoPrompt) {
      void sendMama(autoPrompt, target);
    }
  }

  async function sendMama(raw: string, mealOverride?: MealItem | null) {
    const text = raw.trim();
    if (!text || isSendingRef.current) return;
    const curKey = todayKey();
    const cur = dailyUsage.dateKey === curKey ? dailyUsage : { dateKey: curKey, chats: 0, scans: 0 };
    if (!prefs.isPro && cur.chats >= FREE_DAILY_CHATS) {
      setPaywallReason(
        "You've used today's 5 free Mama chats. Upgrade to Mama Dish Pro for unlimited swaps & live coaching."
      );
      return;
    }

    const priorHistory = mamaThread
      .filter((m) => m && typeof m.text === 'string' && m.text !== 'Thinking...')
      .slice(-4)
      .map((m) => ({ role: m.role, text: m.text }));

    isSendingRef.current = true;
    setMamaBusy(true);
    setMamaInput('');
    setDailyUsage({ ...cur, chats: cur.chats + 1 });
    setMamaThread((prev) => [...prev, { role: 'user', text }, { role: 'mama', text: 'Thinking...' }]);

    try {
      const targetMeal = mealOverride !== undefined ? mealOverride : sheetMeal || activeMeal;
      const res = await fetch('/api/mama', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          goal,
          dishId: targetMeal?.id,
          dishTitle: targetMeal?.title,
          streak,
          todayPct,
          history: priorHistory,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        reply?: unknown;
        actions?: MamaClientAction[];
        quickReplies?: unknown[];
      };
      const reply =
        typeof json.reply === 'string' && json.reply.trim()
          ? json.reply.trim()
          : 'Keep oil light and stay steady on your plan.';
      setMamaThread((prev) => [...prev.slice(0, -1), { role: 'mama', text: reply }]);
      if (Array.isArray(json.quickReplies)) {
        const safeChips = Array.from(
          new Set(
            json.quickReplies
              .map((q) => (typeof q === 'string' ? q.trim() : ''))
              .filter((q) => q.length > 0 && q.length <= 64)
          )
        ).slice(0, 4);
        if (safeChips.length) {
          setMamaQuickReplies(safeChips);
        }
      }
      if (Array.isArray(json.actions) && json.actions.length) {
        executeMamaActions(json.actions);
      }
    } catch {
      setMamaThread((prev) => [
        ...prev.slice(0, -1),
        { role: 'mama', text: 'Mama is catching her breath — try again in a second.' },
      ]);
    } finally {
      isSendingRef.current = false;
      setMamaBusy(false);
    }
  }

  function buildShareUrl(meal: MealItem) {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?goal=${encodeURIComponent(goal)}&dish=${encodeURIComponent(
      meal.id
    )}`;
  }

  async function handleSignOut() {
    await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {});
    setUser(null);
    showToast('Signed out');
    router.refresh();
  }

  // Weekly 7-dot strip + Calendar month values
  const weeklyStrip = useMemo(() => {
    const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const base = new Date();
    const out: { key: string; letter: string; pct: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      out.push({ key: k, letter: letters[d.getDay()], pct: getDatePct(k) });
    }
    return out;
  }, [getDatePct]);

  const todayPlates = useMemo(
    () => plateHistory.filter((p) => p.dateKey === todayKey()).slice().reverse(),
    [plateHistory]
  );

  const calRefDate = new Date();
  calRefDate.setDate(1);
  calRefDate.setMonth(calRefDate.getMonth() + calMonthOffset);
  const calYear = calRefDate.getFullYear();
  const calMonth = calRefDate.getMonth();
  const calMonthName = calRefDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
  let onPlanCount = 0;
  for (let d = 1; d <= totalDays; d++) {
    const dk = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (getDatePct(dk) >= 60) onPlanCount += 1;
  }

  const shareMeal = sheetMeal || activeMeal;
  const shareUrl = shareMeal ? buildShareUrl(shareMeal) : '';
  const shareText = shareMeal
    ? `${shareMeal.title} (${shareMeal.time} min · ${goalLabel}) on Mama Dish`
    : 'Mama Dish';

  const curUsage =
    dailyUsage.dateKey === todayKey() ? dailyUsage : { dateKey: todayKey(), chats: 0, scans: 0 };
  const chatsLeft = Math.max(0, FREE_DAILY_CHATS - curUsage.chats);
  const scansLeft = Math.max(0, FREE_DAILY_SCANS - curUsage.scans);

  const activeTourStep =
    hydrated &&
    tourIdx >= 0 &&
    tourIdx < TOUR_STEPS.length &&
    !activeSheet &&
    !authModalStep &&
    !scanOpen &&
    !pickCandidate &&
    !celebration &&
    !paywallReason
      ? TOUR_STEPS[tourIdx]
      : null;

  return (
    <div className={styles.shell}>
      {/* ===== TIKTOK-STYLE SLIM LEFT SIDEBAR ===== */}
      <aside className={styles.sidebar} aria-label="Primary navigation">
        <Link href="/" className={styles.sideBrand}>
          <span className={styles.sideMascot}>
            <MamaMascot size={36} pose={feedLoading ? 'thinking' : mamaHappy ? 'happy' : 'idle'} />
          </span>
          <span className={styles.sideWordmark}>mama</span>
        </Link>

        <button
          type="button"
          className={`${styles.sideNavBtn} ${!activeSheet ? styles.sideNavBtnActive : ''}`}
          onClick={() => setActiveSheet(null)}
        >
          <Home size={20} />
          <span className={styles.sideLabel}>For You</span>
        </button>

        <button
          type="button"
          className={styles.sideNavBtn}
          onClick={openScanModal}
        >
          <ScanLine size={20} />
          <span className={styles.sideLabel}>Scan Plate</span>
        </button>

        <button
          type="button"
          className={`${styles.sideNavBtn} ${activeSheet === 'saved' ? styles.sideNavBtnActive : ''}`}
          onClick={() => setActiveSheet((cur) => (cur === 'saved' ? null : 'saved'))}
        >
          <Heart size={20} />
          <span className={styles.sideLabel}>Saved{savedMeals.length ? ` (${savedMeals.length})` : ''}</span>
        </button>

        <button
          type="button"
          data-tour="goal-tablet"
          className={`${styles.sideNavBtn} ${activeSheet === 'calendar' ? styles.sideNavBtnActive : ''}`}
          onClick={() => {
            advanceTourIf('goal');
            setActiveSheet((cur) => (cur === 'calendar' ? null : 'calendar'));
          }}
        >
          <Calendar size={20} />
          <span className={styles.sideLabel}>Calendar{streak > 0 ? ` · ${streak}d` : ''}</span>
        </button>

        <button
          type="button"
          className={`${styles.sideNavBtn} ${activeSheet === 'mama' ? styles.sideNavBtnActive : ''}`}
          onClick={() =>
            activeSheet === 'mama' ? setActiveSheet(null) : openMama(activeMeal)
          }
        >
          <Send size={19} />
          <span className={styles.sideLabel}>Ask Mama</span>
        </button>

        <button
          type="button"
          className={`${styles.sideNavBtn} ${activeSheet === 'profile' ? styles.sideNavBtnActive : ''}`}
          onClick={() => setActiveSheet((cur) => (cur === 'profile' ? null : 'profile'))}
        >
          <User size={20} />
          <span className={styles.sideLabel}>
            {user ? user.name.split(' ')[0] : 'Profile'}
          </span>
        </button>

        <div className={styles.sideDivider} />

        <div className={styles.sideGoalsSection} data-tour="goal-desktop">
          <span className={styles.sideGoalsTitle}>Meal Time</span>
          <div className={styles.periodRow}>
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`${styles.periodBtn} ${period === p.id ? styles.periodBtnActive : ''}`}
                onClick={() => void loadFeed(goal, p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className={styles.sideGoalsTitle}>
            {feedLoading ? 'Tuning feed...' : 'Goals'}
          </span>
          {goals.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`${styles.sideGoalBtn} ${goal === g.id ? styles.sideGoalBtnActive : ''}`}
              onClick={() => void loadFeed(g.id, period)}
            >
              <span>{g.label}</span>
              {goal === g.id && todayPct > 0 && <span>{todayPct}%</span>}
            </button>
          ))}
        </div>

        <div className={styles.sideBottom}>
          {user ? (
            <button
              type="button"
              className={styles.sideNavBtn}
              onClick={() => void handleSignOut()}
              title={`Signed in as ${user.email}`}
            >
              <LogOut size={19} />
              <span className={styles.sideLabel}>Sign out</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className={styles.sideSignupBtn}
                onClick={() => setAuthModalStep('signup')}
              >
                <span className={styles.sideLabel}>Sign up</span>
              </button>
              <button
                type="button"
                className={styles.sideNavBtn}
                onClick={() => setAuthModalStep('signin')}
              >
                <LogIn size={19} />
                <span className={styles.sideLabel}>Sign in</span>
              </button>
            </>
          )}

          <a
            href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.sideNavBtn}
          >
            <Smartphone size={19} />
            <span className={styles.sideLabel}>Get App</span>
          </a>

          <div className={styles.sideLegal}>
            <Link href="/about">About</Link>
            <span>·</span>
            <Link href="/privacy">Privacy</Link>
            <span>·</span>
            <Link href="/terms">Terms</Link>
            <span>·</span>
            <Link href="/delete-account">Delete</Link>
          </div>
        </div>
      </aside>

      {/* ===== CENTER OPEN VIDEO STAGE ===== */}
      <main className={styles.stage}>
        {/* Mobile top glass bar matching app: [Goal · %]   [Saved] [Profile] */}
        <header className={styles.mobileTopBar}>
          <button
            type="button"
            data-tour="goal-mobile"
            className={styles.glassPill}
            onClick={() => {
              advanceTourIf('goal');
              setPopoverOpen((v) => !v);
            }}
          >
            <span className={styles.goalFill} style={{ width: `${todayPct}%` }} />
            <span className={styles.glassPillText}>
              {goalObj?.shortLabel || goalLabel}
              {todayPct > 0 ? ` · ${todayPct}%` : ''}
            </span>
          </button>

          <div className={styles.mobileTopRight}>
            <button
              type="button"
              className={styles.glassCircle}
              aria-label="Saved meals"
              onClick={() => setActiveSheet((c) => (c === 'saved' ? null : 'saved'))}
            >
              <Bookmark size={15} />
            </button>
            <button
              type="button"
              className={styles.glassCircle}
              aria-label="Food Calendar"
              onClick={() => setActiveSheet((c) => (c === 'calendar' ? null : 'calendar'))}
            >
              <Calendar size={15} />
            </button>
            <button
              type="button"
              className={styles.glassCircle}
              aria-label="Profile and settings"
              onClick={() => setActiveSheet((c) => (c === 'profile' ? null : 'profile'))}
            >
              {user ? (
                <strong style={{ fontSize: 12.5 }}>
                  {(user.name.trim() || user.email || 'M').charAt(0).toUpperCase()}
                </strong>
              ) : (
                <User size={15} />
              )}
            </button>
          </div>
        </header>

        {/* Mobile Goal & Weekly Progress Popover */}
        {popoverOpen && (
          <div className={styles.popover}>
            <div className={styles.mobilePeriods} style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.popoverChip} ${period === p.id ? styles.popoverChipActive : ''}`}
                  style={{ padding: '6px 4px', textAlign: 'center', fontSize: 10.5 }}
                  onClick={() => void loadFeed(goal, p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className={styles.popoverChips}>
              {goals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`${styles.popoverChip} ${goal === g.id ? styles.popoverChipActive : ''}`}
                  onClick={() => void loadFeed(g.id, period)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#D9E5C3', textTransform: 'uppercase' }}>
                  {streak > 0 ? `${streak}-day streak` : 'This week'}
                </span>
                <button
                  type="button"
                  className={styles.relogBtn}
                  onClick={() => {
                    setPopoverOpen(false);
                    setActiveSheet('calendar');
                  }}
                >
                  Calendar
                </button>
              </div>
              <div className={styles.weekDotsRow}>
                {weeklyStrip.map((w) => (
                  <div key={w.key} className={styles.weekDotCol}>
                    <span
                      className={`${styles.weekDot} ${
                        w.pct >= 60 ? styles.weekDotOn : w.pct > 0 ? styles.weekDotPart : ''
                      }`}
                    />
                    <span>{w.letter}</span>
                  </div>
                ))}
              </div>
            </div>

            {todayPlates.length > 0 && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: 'rgba(248,245,239,0.7)' }}>
                  <span>Today · {todayPct}%</span>
                  {todayPlates.length > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPopoverOpen(false);
                        setActiveSheet('calendar');
                      }}
                      style={{ border: 'none', background: 'none', color: '#D9E5C3', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                    >
                      +{todayPlates.length - 2} more
                    </button>
                  )}
                </div>
                {todayPlates.slice(0, 2).map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.dishName}
                    </span>
                    <button
                      type="button"
                      className={styles.relogBtn}
                      onClick={() => recordPlateAndCelebrate(p.dishName, p.verdictTag, p.goalDelta)}
                    >
                      Had again
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isSpeed2x && <div className={styles.speedBadge}>2x speed</div>}

        <div className={styles.scroller} ref={scrollerRef} onScroll={handleScroll}>
          {meals.map((meal, idx) => {
            const cacheKey = `${meal.id}::${goal}`;
            const liveList = liveVideos[cacheKey] || [];
            const choice = videoChoiceIdx[cacheKey] || 0;
            const live = liveList.length > 0 ? liveList[choice % liveList.length] : undefined;
            const videoSrc = live?.streamUrl || meal.video || '';
            const posterSrc = live?.coverUrl || meal.poster;
            const handle = live?.author || meal.author;
            const saveKey = `${meal.id}::${goal}`;
            const isSaved = savedMeals.some((s) => s.key === saveKey);
            const isPaused = pausedIdx === idx;
            const hasAltClips = liveList.length > 1;
            const topIngs = meal.ingredients
              .slice(0, 3)
              .map((i) => i[0])
              .join(', ');
            const costStr = formatLocalMealCost(meal.estCostUsd, prefs.country);

            return (
              <section key={`${meal.id}-${goal}`} className={styles.slide}>
                <div
                  className={styles.ambient}
                  style={{ backgroundImage: `url("${posterSrc.replace(/"/g, '%22')}")` }}
                />

                <div className={styles.videoRow}>
                  <div className={styles.cardWrap}>
                    <div
                      className={`${styles.depthCard} ${
                        idx % 2 === 0 ? styles.depthCardEven : styles.depthCardOdd
                      }`}
                    />
                    <div
                      data-tour={idx === safeIndex ? 'video-card' : undefined}
                      className={`${styles.videoCard} ${
                        idx % 2 === 0 ? styles.videoCardEven : styles.videoCardOdd
                      }`}
                      onPointerDown={() => {
                        if (idx !== safeIndex || pausedIdx === idx) return;
                        if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
                        holdTimerRef.current = setTimeout(() => {
                          setIsSpeed2x(true);
                        }, 270);
                      }}
                      onPointerUp={() => {
                        if (holdTimerRef.current) {
                          clearTimeout(holdTimerRef.current);
                          holdTimerRef.current = null;
                        }
                        if (isSpeed2x) setIsSpeed2x(false);
                      }}
                      onPointerLeave={() => {
                        if (holdTimerRef.current) {
                          clearTimeout(holdTimerRef.current);
                          holdTimerRef.current = null;
                        }
                        if (isSpeed2x) setIsSpeed2x(false);
                      }}
                      onPointerCancel={() => {
                        if (holdTimerRef.current) {
                          clearTimeout(holdTimerRef.current);
                          holdTimerRef.current = null;
                        }
                        if (isSpeed2x) setIsSpeed2x(false);
                      }}
                      onClick={() => {
                        if (isSpeed2x) return;
                        const nowMs = Date.now();
                        if (lastTapRef.current.idx === idx && nowMs - lastTapRef.current.ts < 280) {
                          lastTapRef.current = { idx: -1, ts: 0 };
                          if (!isSaved) toggleSave(meal);
                          setBurstIdx(idx);
                          setTimeout(() => setBurstIdx((cur) => (cur === idx ? null : cur)), 650);
                          return;
                        }
                        lastTapRef.current = { idx, ts: nowMs };
                        const v = videoRefs.current[idx];
                        if (!v) return;
                        if (v.paused) {
                          setPausedIdx(null);
                          v.play().catch(() => {});
                        } else {
                          setPausedIdx(idx);
                          v.pause();
                        }
                      }}
                    >
                      <img
                        src={posterSrc}
                        alt={meal.title}
                        className={styles.posterImg}
                        onError={(e) => {
                          const fallback =
                            VERIFIED_FOOD_PLACEHOLDERS[
                              idx % VERIFIED_FOOD_PLACEHOLDERS.length
                            ];
                          if (e.currentTarget.src !== fallback) {
                            e.currentTarget.src = fallback;
                          }
                        }}
                      />
                      {videoSrc && (
                        <video
                          ref={(el) => {
                            videoRefs.current[idx] = el;
                            if (el) {
                              el.defaultMuted = true;
                              el.muted = muted;
                            }
                          }}
                          src={videoSrc}
                          poster={posterSrc}
                          className={styles.videoEl}
                          autoPlay={idx === safeIndex}
                          loop
                          muted
                          playsInline
                          preload={Math.abs(idx - safeIndex) <= 1 ? 'auto' : 'metadata'}
                          onLoadStart={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: true }))
                          }
                          onWaiting={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: true }))
                          }
                          onCanPlay={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }))
                          }
                          onPlaying={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }))
                          }
                          onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            if (!v.duration || !Number.isFinite(v.duration)) return;
                            const pct = Math.min(100, (v.currentTime / v.duration) * 100);
                            setProgressMap((prev) => ({ ...prev, [idx]: pct }));
                          }}
                        />
                      )}
                      <div className={styles.videoGrad} />

                      {videoSrc && bufferingIdx[idx] && <div className={styles.bufferLine} />}

                      {videoSrc && !bufferingIdx[idx] && (
                        <div
                          className={styles.scrubberTrack}
                          onClick={(e) => {
                            e.stopPropagation();
                            const v = videoRefs.current[idx];
                            if (!v || !v.duration) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const ratio = Math.max(
                              0,
                              Math.min(1, (e.clientX - rect.left) / rect.width)
                            );
                            v.currentTime = ratio * v.duration;
                          }}
                        >
                          <div className={styles.scrubberBar}>
                            <div
                              className={styles.scrubberFill}
                              style={{ width: `${progressMap[idx] || 0}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {burstIdx === idx && (
                        <div className={styles.heartBurst}>
                          <Heart size={86} fill="#F87171" color="#F87171" />
                        </div>
                      )}

                      {isPaused && (
                        <div className={styles.pauseBadge}>
                          <div className={styles.pauseIconWrap}>
                            <Play size={24} fill="currentColor" />
                          </div>
                        </div>
                      )}

                      {/* Rich Dish Capsule (Title + Tag · Time · Cost · Ingredients + Inline Share) */}
                      <div
                        className={styles.captionWrap}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-tour={idx === safeIndex ? 'recipe-capsule' : undefined}
                          className={styles.dishCapsule}
                          onClick={() => openRecipeFor(meal)}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <h2 className={styles.dishTitle}>{meal.title}</h2>
                            <p
                              className={styles.dishMeta}
                              style={{
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {meal.tag} · {meal.time}m · {costStr}
                              {topIngs ? ` · ${topIngs}` : ''}
                            </p>
                          </div>
                          <span className={styles.capsuleActions}>
                            <span
                              role="button"
                              aria-label={`Share ${meal.title}`}
                              className={styles.capsuleIconBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSheetMeal(meal);
                                setCopiedLink(false);
                                setActiveSheet('share');
                              }}
                            >
                              <Share2 size={14} />
                            </span>
                            <span className={styles.capsuleIconBtn}>
                              <ChevronRight size={16} />
                            </span>
                          </span>
                        </button>

                        <div className={styles.creatorRow}>
                          {handle && (
                            <a
                              href={`https://www.tiktok.com/@${encodeURIComponent(handle)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.creatorChip}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              <span>@{handle}</span>
                              <ArrowUpRight size={12} />
                            </a>
                          )}
                          {hasAltClips && (
                            <button
                              type="button"
                              className={styles.altBtn}
                              onClick={() => {
                                setVideoChoiceIdx((prev) => ({
                                  ...prev,
                                  [cacheKey]: (prev[cacheKey] || 0) + 1,
                                }));
                                showToast('Next clip');
                              }}
                            >
                              <RefreshCw size={11} />
                              <span>Next clip</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Action Rail matching Mobile: Mama · Scan · Pick · Save · Recipe · Sound */}
                  <div className={styles.actionRail}>
                    <div className={styles.mamaRailWrap}>
                      {idx === safeIndex && mamaEcho && (
                        <div className={styles.mamaEchoBubble}>
                          <span>{mamaEcho}</span>
                          {undoDroppedTitle && (
                            <button
                              type="button"
                              className={styles.undoInlineBtn}
                              onClick={() => {
                                updatePrefs({
                                  neverShowDishes: prefs.neverShowDishes.filter(
                                    (d) => d !== undoDroppedTitle
                                  ),
                                });
                                setMamaEcho(null);
                                setUndoDroppedTitle(null);
                                showToast('Restored dish');
                              }}
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        className={styles.railBtn}
                        onClick={() => openMama(meal)}
                      >
                        <span className={`${styles.railCircle} ${styles.railCircleMama}`}>
                          <MamaMascot
                            size={44}
                            pose={mamaBusy ? 'thinking' : mamaHappy ? 'happy' : 'idle'}
                          />
                        </span>
                        <span>Mama</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      className={styles.railBtn}
                      onClick={openScanModal}
                    >
                      <span
                        data-tour={idx === safeIndex ? 'scan-btn' : undefined}
                        className={`${styles.railCircle} ${styles.railCircleScan}`}
                      >
                        <ScanLine size={20} />
                      </span>
                      <span>Scan</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      onClick={openPickDice}
                    >
                      <span
                        data-tour={idx === safeIndex ? 'pick-btn' : undefined}
                        className={styles.railCircle}
                      >
                        <Dices size={20} />
                      </span>
                      <span>Pick</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      onClick={() => toggleSave(meal)}
                    >
                      <span
                        className={`${styles.railCircle} ${isSaved ? styles.railCircleSaved : ''}`}
                      >
                        <Heart size={20} fill={isSaved ? '#F87171' : 'none'} />
                      </span>
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      onClick={() => openRecipeFor(meal)}
                    >
                      <span className={styles.railCircle}>
                        <BookOpen size={19} />
                      </span>
                      <span>Recipe</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      onClick={() => {
                        setMuted((m) => {
                          showToast(!m ? 'Muted' : 'Sound on');
                          return !m;
                        });
                      }}
                      aria-label={muted ? 'Unmute video' : 'Mute video'}
                    >
                      <span className={`${styles.railCircle} ${styles.railCircleSmall}`}>
                        {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                      </span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* TikTok-style floating Up / Down arrows */}
        <div
          className={`${styles.floatingNav} ${
            activeSheet && activeSheet !== 'profile' ? styles.floatingNavShifted : ''
          }`}
        >
          <button
            type="button"
            className={styles.floatingBtn}
            aria-label="Previous dish"
            disabled={safeIndex <= 0}
            onClick={() => stepSlide(-1)}
          >
            <ArrowUp size={20} />
          </button>
          <button
            type="button"
            className={styles.floatingBtn}
            aria-label="Next dish"
            disabled={safeIndex >= meals.length - 1}
            onClick={() => stepSlide(1)}
          >
            <ArrowDown size={20} />
          </button>
        </div>
      </main>

      {/* ===== DOCKED TRANSLUCENT RIGHT DRAWER: RECIPE ===== */}
      {activeSheet === 'recipe' && sheetMeal && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>{sheetMeal.title}</h2>
                <p className={styles.sheetSub}>
                  {sheetMeal.tag} · {sheetMeal.time} min ·{' '}
                  {formatLocalMealCost(sheetMeal.estCostUsd, prefs.country)} est.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={styles.sheetClose}
                  title="Hide this dish from feed"
                  aria-label="Hide dish"
                  onClick={() => hideDish(sheetMeal)}
                >
                  <EyeOff size={15} />
                </button>
                <button
                  type="button"
                  className={styles.sheetClose}
                  onClick={() => setActiveSheet(null)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {sheetMeal.mamaTip && (
              <div
                className={styles.cardBox}
                style={{
                  background: 'rgba(88, 103, 58, 0.24)',
                  borderColor: 'rgba(217, 229, 195, 0.22)',
                  fontSize: 12.5,
                  color: '#D9E5C3',
                }}
              >
                Mama: &ldquo;{sheetMeal.mamaTip}&rdquo;
              </div>
            )}

            <div className={styles.sheetScroll}>
              <div className={styles.portionRow}>
                <span className={styles.sheetSub} style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Ingredients
                </span>
                <div className={styles.portionPills}>
                  {([1, 2] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`${styles.portionBtn} ${portions === n ? styles.portionBtnActive : ''}`}
                      onClick={() => setPortions(n)}
                    >
                      {n}x
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.cardBox}>
                {sheetMeal.ingredients.map(([name, qty]) => {
                  const checked = checkedIngs.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`${styles.ingCheckBtn} ${checked ? styles.ingDone : ''}`}
                      onClick={() =>
                        setCheckedIngs((prev) =>
                          prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
                        )
                      }
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 9,
                            border: checked ? 'none' : '1.5px solid rgba(255,252,247,0.34)',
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
                        <strong>{name}</strong>
                      </span>
                      <span>{scaleAmount(qty, portions)}</span>
                    </button>
                  );
                })}
              </div>

              {sheetMeal.steps.map((step, i) => {
                const mins = extractStepMinutes(step);
                const isActiveStepTimer = stepTimer?.stepIdx === i;
                return (
                  <div key={i} className={styles.stepRow}>
                    <span className={styles.stepNum}>{i + 1}</span>
                    <div>
                      <span>{step}</span>
                      {mins && (
                        <div>
                          <button
                            type="button"
                            className={styles.timerChip}
                            onClick={() =>
                              setStepTimer({
                                stepIdx: i,
                                remaining: mins * 60,
                                running: true,
                              })
                            }
                          >
                            <Timer size={12} />
                            <span>
                              {isActiveStepTimer ? `Restart ${mins}m` : `Start ${mins}m timer`}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {stepTimer && (
              <div className={styles.timerBar}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Timer size={15} />
                  <span>
                    Step {stepTimer.stepIdx + 1}: {formatTimer(stepTimer.remaining)}
                  </span>
                </span>
                <div className={styles.timerBarActions}>
                  <button
                    type="button"
                    className={styles.timerBarBtn}
                    onClick={() =>
                      setStepTimer((prev) => (prev ? { ...prev, running: !prev.running } : null))
                    }
                  >
                    {stepTimer.running ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className={styles.timerBarBtn}
                    onClick={() => setStepTimer(null)}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className={styles.sheetFooter}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => openMama(sheetMeal, 'Swap an ingredient')}
              >
                Swap item
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() =>
                  recordPlateAndCelebrate(sheetMeal.title, goalLabel, 34, sheetMeal.id)
                }
              >
                Ate This
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== DOCKED RIGHT DRAWER: FOOD CALENDAR ===== */}
      {activeSheet === 'calendar' && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>Your Food Calendar</h2>
                <p className={styles.sheetSub}>Tracking {goalLabel}</p>
              </div>
              <button
                type="button"
                className={styles.sheetClose}
                onClick={() => setActiveSheet(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.calStats}>
              <div className={styles.cardBox}>
                <strong>{streak} days</strong>
                <div className={styles.sheetSub}>Streak</div>
              </div>
              <div className={styles.cardBox}>
                <strong>{onPlanCount} days</strong>
                <div className={styles.sheetSub}>On plan this month</div>
              </div>
            </div>

            {/* Month switcher with previous-month Pro lock matching mobile */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                className={styles.sheetClose}
                aria-label="Previous month"
                onClick={() => {
                  if (!prefs.isPro && calMonthOffset <= 0) {
                    setPaywallReason(
                      'Unlock your full 90-day Food Calendar & past-month streak history with Mama Dish Pro.'
                    );
                    return;
                  }
                  setCalMonthOffset((m) => m - 1);
                }}
              >
                {!prefs.isPro && calMonthOffset <= 0 ? (
                  <Lock size={13} />
                ) : (
                  <ChevronLeft size={15} />
                )}
              </button>
              <strong style={{ fontSize: 13.5 }}>{calMonthName}</strong>
              <button
                type="button"
                className={styles.sheetClose}
                aria-label="Next month"
                disabled={calMonthOffset >= 0}
                style={{ opacity: calMonthOffset >= 0 ? 0.35 : 1 }}
                onClick={() => setCalMonthOffset((m) => Math.min(0, m + 1))}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className={styles.calGrid}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((l, i) => (
                <span key={`${l}-${i}`}>{l}</span>
              ))}
              {Array.from({ length: firstDay }).map((_, i) => (
                <span key={`blank-${i}`} />
              ))}
              {Array.from({ length: totalDays }).map((_, i) => {
                const day = i + 1;
                const dk = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
                  day
                ).padStart(2, '0')}`;
                const pct = getDatePct(dk);
                return (
                  <button
                    key={dk}
                    type="button"
                    className={`${styles.calDay} ${
                      pct >= 60 ? styles.calDayOn : pct > 0 ? styles.calDayPart : ''
                    } ${selectedCalDate === dk ? styles.calDaySel : ''}`}
                    onClick={() => setSelectedCalDate(dk)}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className={styles.sheetScroll}>
              {plateHistory.filter((p) => p.dateKey === selectedCalDate).length === 0 ? (
                <div className={styles.cardBox}>
                  Nothing logged for this day yet. Tap &ldquo;Ate This&rdquo; on any recipe or use Scan Plate to start your streak.
                </div>
              ) : (
                plateHistory
                  .filter((p) => p.dateKey === selectedCalDate)
                  .slice()
                  .reverse()
                  .map((p) => (
                    <div
                      key={p.id}
                      className={styles.cardBox}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block' }}>{p.dishName}</strong>
                        <div className={styles.sheetSub}>
                          +{p.goalDelta}% · {p.verdictTag}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className={styles.relogBtn}
                          onClick={() =>
                            recordPlateAndCelebrate(p.dishName, p.verdictTag, p.goalDelta)
                          }
                        >
                          Had again
                        </button>
                        <button
                          type="button"
                          aria-label="Remove log"
                          className={styles.sheetClose}
                          style={{ width: 26, height: 26 }}
                          onClick={() =>
                            setPlateHistory((prev) => prev.filter((x) => x.id !== p.id))
                          }
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== DOCKED RIGHT DRAWER: SAVED ===== */}
      {activeSheet === 'saved' && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>Saved plates</h2>
                <p className={styles.sheetSub}>
                  {savedMeals.length} saved{user ? ' · synced' : ' on this browser'}
                </p>
              </div>
              <button
                type="button"
                className={styles.sheetClose}
                onClick={() => setActiveSheet(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.sheetScroll}>
              {savedMeals.length === 0 ? (
                <div className={styles.cardBox}>
                  Double-tap any video or tap the heart on the rail to save dishes here.
                </div>
              ) : (
                savedMeals
                  .slice()
                  .reverse()
                  .map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      className={styles.cardBox}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                      onClick={() => openRecipeFor(entry.meal)}
                    >
                      <span>
                        <strong>{entry.meal.title}</strong>
                        <span className={styles.sheetSub} style={{ display: 'block' }}>
                          {entry.goalLabel} · {entry.meal.time} min
                        </span>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== DOCKED RIGHT DRAWER: MAMA TALK ===== */}
      {activeSheet === 'mama' && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div className={styles.mamaHeadBrand}>
                <div className={styles.mamaBadge}>
                  <MamaMascot size={42} pose={mamaBusy ? 'thinking' : 'idle'} />
                </div>
                <div>
                  <h2 className={styles.sheetTitle}>Mama</h2>
                  <p className={styles.sheetSub}>
                    {!prefs.isPro && chatsLeft <= 2
                      ? `${chatsLeft} free chats left today`
                      : 'Controls feed · swaps · tips'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.sheetClose}
                onClick={() => setActiveSheet(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.sheetScroll}>
              {mamaThread.map((msg, i) => (
                <div
                  key={i}
                  className={`${styles.bubble} ${
                    msg.role === 'mama' ? styles.bubbleMama : styles.bubbleUser
                  }`}
                >
                  {String(msg.text ?? '')}
                </div>
              ))}
            </div>

            <div className={styles.quickChipsRow}>
              {mamaQuickReplies
                .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
                .map((q, idx) => (
                  <button
                    key={`${q}-${idx}`}
                    type="button"
                    className={styles.quickChipBtn}
                    disabled={mamaBusy}
                    onClick={() => void sendMama(q)}
                  >
                    {String(q)}
                  </button>
                ))}
            </div>

            <form
              className={styles.chatRow}
              onSubmit={(e) => {
                e.preventDefault();
                void sendMama(mamaInput);
              }}
            >
              <input
                type="text"
                className={styles.chatInput}
                placeholder='Ask a swap or say "pick for me"...'
                maxLength={240}
                value={mamaInput}
                onChange={(e) => setMamaInput(e.target.value)}
              />
              <button
                type="submit"
                className={styles.chatSend}
                disabled={mamaBusy}
                aria-label="Send"
              >
                <ArrowUp size={18} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===== CENTERED WARM CREAM MODAL: PROFILE / KITCHEN PASS ===== */}
      {activeSheet === 'profile' && (
        <ProfileDrawerContent
          user={user}
          goal={goal}
          goals={goals}
          todayPct={todayPct}
          streak={streak}
          prefs={prefs}
          onUpdatePrefs={updatePrefs}
          onSelectGoal={(g) => void loadFeed(g, period)}
          onOpenAuth={(st) => setAuthModalStep(st)}
          onSignOut={() => void handleSignOut()}
          onOpenPaywall={() =>
            setPaywallReason('Unlock unlimited scans, Mama swaps, and 90-day calendar history.')
          }
          onReplayTour={() => {
            setActiveSheet(null);
            setTourIdx(0);
          }}
          onReplayWelcome={() => setAuthModalStep('onboarding')}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {/* ===== DOCKED RIGHT DRAWER: SHARE ===== */}
      {activeSheet === 'share' && shareMeal && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>Share this dish</h2>
                <p className={styles.sheetSub}>Opens straight to {goalLabel}</p>
              </div>
              <button
                type="button"
                className={styles.sheetClose}
                onClick={() => setActiveSheet(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.sharePreview}>
              <img src={shareMeal.poster} alt={shareMeal.title} className={styles.shareThumb} />
              <div>
                <strong>{shareMeal.title}</strong>
                <div className={styles.sheetSub}>
                  {shareMeal.tag} · {shareMeal.time} min
                </div>
              </div>
            </div>
            <div className={styles.shareLinkRow}>
              <input
                type="text"
                readOnly
                value={shareUrl}
                className={styles.shareUrl}
                aria-label="Share link"
              />
              <button
                type="button"
                className={styles.shareCopy}
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(shareUrl)
                    .then(() => {
                      setCopiedLink(true);
                      showToast('Share link copied');
                    })
                    .catch(() => showToast('Select link to copy'));
                }}
              >
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className={styles.shareSocials}>
              <a
                className={styles.socialBtn}
                href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.socialCircle} style={{ background: '#1F8E50' }}>
                  WA
                </span>
                <span>WhatsApp</span>
              </a>
              <a
                className={styles.socialBtn}
                href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.socialCircle} style={{ background: '#1C1E1A' }}>
                  X
                </span>
                <span>X</span>
              </a>
              <a
                className={styles.socialBtn}
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.socialCircle} style={{ background: '#2481CC' }}>
                  TG
                </span>
                <span>Telegram</span>
              </a>
              {canNativeShare && (
                <button
                  type="button"
                  className={styles.socialBtn}
                  onClick={() => {
                    navigator
                      .share({ title: shareMeal.title, text: shareText, url: shareUrl })
                      .catch(() => {});
                  }}
                >
                  <span className={styles.socialCircle} style={{ background: '#58673A' }}>
                    <Share2 size={16} />
                  </span>
                  <span>More</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== CENTERED MODALS: AUTH, VISION SCAN, 3D DICE PICK, CELEBRATION, PAYWALL, TOUR ===== */}
      {authModalStep && (
        <AuthOnboardingModal
          initialStep={authModalStep}
          goals={goals}
          activeGoal={goal}
          onClose={() => setAuthModalStep(null)}
          onAuthenticated={(nextUser, isNew) => {
            setUser(nextUser);
            showToast(isNew ? `Welcome, ${nextUser.name}!` : `Signed in as ${nextUser.name}`);
            if (isNew) {
              const c = getCountryById(prefs.country);
              fetch('/api/sync/preferences', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  country: c.id,
                  countryName: c.name,
                  currencyCode: c.currencyCode,
                  currencySymbol: c.currencySymbol,
                  weeklyBudget: prefs.weeklyBudget,
                  cookingGear: prefs.cookingGear,
                  timeLimitMinutes: prefs.timeLimitMinutes,
                  cuisineAnchor: prefs.cuisineAnchor,
                  dietaryRestrictions: prefs.dietaryRestrictions,
                }),
              }).catch(() => {});
              // Pull a brand-new set of live OpenRouter AI meals for this new account so nothing repeats!
              void loadFeed(goal, period, {
                extraExclude: rawMeals.slice(0, 8).map((m) => m.title),
                silentEcho: true,
              });
            }
            router.refresh();
          }}
          onSelectGoal={(nextGoal) => {
            void loadFeed(nextGoal, period, {
              extraExclude: rawMeals.slice(0, 6).map((m) => m.title),
            });
          }}
        />
      )}

      {scanOpen && (
        <VisionScanModal
          goal={goal}
          goalLabel={goalLabel}
          scansRemaining={scansLeft}
          isPro={prefs.isPro}
          onClose={() => setScanOpen(false)}
          onConsumedScan={() => {
            const curKey = todayKey();
            setDailyUsage((prev) => {
              const base =
                prev.dateKey === curKey ? prev : { dateKey: curKey, chats: 0, scans: 0 };
              return { ...base, scans: base.scans + 1 };
            });
          }}
          onLogScannedPlate={(res: VisionScanResult) => {
            setScanOpen(false);
            recordPlateAndCelebrate(res.dishName, res.impactTag, res.goalDelta);
          }}
          onApplyIngredients={(items: string[]) => {
            setScanOpen(false);
            if (!items.length) return;
            const lowers = items.map((x) => x.toLowerCase());
            setRawMeals((prev) => {
              const scored = [...prev].sort((a, b) => {
                const aText = `${a.title} ${a.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
                const bText = `${b.title} ${b.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
                const aHits = lowers.filter((k) => aText.includes(k)).length;
                const bHits = lowers.filter((k) => bText.includes(k)).length;
                return bHits - aHits;
              });
              return scored;
            });
            setActiveIndex(0);
            if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
            flashEcho(`Matched to ${items.slice(0, 2).join(', ')}`);
          }}
        />
      )}

      {pickCandidate && (
        <RollRevealModal
          meal={pickCandidate}
          countryId={prefs.country}
          goalLabel={goalLabel}
          onClose={() => setPickCandidate(null)}
          onRollAgain={openPickDice}
          onCookThis={(winner) => {
            setPickCandidate(null);
            const idx = meals.findIndex((m) => m.id === winner.id);
            if (idx >= 0) {
              setActiveIndex(idx);
              const target = scrollerRef.current?.children[idx] as HTMLElement | undefined;
              if (target) target.scrollIntoView({ behavior: 'smooth' });
            }
            openRecipeFor(winner);
          }}
        />
      )}

      {celebration && (
        <CelebrationModal
          dishTitle={celebration.dishTitle}
          goalLabel={goalLabel}
          beforePct={celebration.beforePct}
          afterPct={celebration.afterPct}
          streak={Math.max(1, streak)}
          onClose={() => setCelebration(null)}
          onShareWin={(msg) => {
            if (canNativeShare) {
              navigator.share({ text: msg, url: window.location.origin }).catch(() => {});
            } else {
              navigator.clipboard
                ?.writeText(`${msg} ${window.location.origin}`)
                .then(() => showToast('Progress copied to clipboard'))
                .catch(() => {});
            }
          }}
        />
      )}

      {paywallReason !== null && (
        <MamaPaywallModal
          countryId={prefs.country}
          reasonLabel={paywallReason || undefined}
          onClose={() => setPaywallReason(null)}
          onUnlockPreview={() => {
            updatePrefs({ isPro: true });
            setPaywallReason(null);
            showToast('Mama Dish Pro unlocked');
          }}
        />
      )}

      {activeTourStep && (
        <FeedTourOverlay
          step={activeTourStep}
          onNext={() =>
            setTourIdx((cur) => (cur + 1 >= TOUR_STEPS.length ? -1 : cur + 1))
          }
          onSkip={() => setTourIdx(-1)}
        />
      )}

      {(feedLoading || loadingMore) && (
        <div className={styles.feedLoaderOverlay}>
          <MamaMascot size={24} pose="thinking" />
          <span>{feedLoading ? 'Tuning your feed...' : 'Finding another plate...'}</span>
        </div>
      )}

      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
