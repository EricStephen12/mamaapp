'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudSun,
  Dices,
  Droplets,
  Dumbbell,
  EyeOff,
  Flame,
  Heart,
  Home,
  Leaf,
  Lock,
  LogIn,
  LogOut,
  Moon,
  PersonStanding,
  Play,
  RefreshCw,
  ScanLine,
  Send,
  Share2,
  Smartphone,
  Sun,
  Timer,
  User,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildPrefsForCountry,
  convertMealCostNumeric,
  detectBrowserCountry,
  formatLocalMealCost,
  getCountryById,
  isMealCompliantWithPrefs,
} from '@/lib/countries';
import {
  pickOneRandomPlaceholder,
  VERIFIED_FOOD_PLACEHOLDERS,
} from '@/lib/placeholders';
import {
  buildWebSmartMarketList,
  formatWebMarketListShareText,
} from '@/lib/smartMarketList';
import { checkAndFireScheduledWebNudge } from '@/lib/webNotifications';
import type {
  CalendarEntryRecord,
  GoalId,
  GoalOption,
  KitchenPassPrefs,
  MamaClientAction,
  MealItem,
  MealPeriod,
  PantryItemRecord,
  PlannedMeal,
  PlateLog,
  SessionUser,
  VisionScanResult,
} from '@/lib/types';
import { AuthOnboardingModal, type AuthOverlayStep } from './AuthOnboardingModal';
import { CameraHomeScreen } from './CameraHomeScreen';
import { CelebrationModal } from './CelebrationModal';
import { FeedTourOverlay, type WebTourStepId } from './FeedTourOverlay';
import { GetAppModal } from './GetAppModal';
import { MamaMascot } from './MamaMascot';
import { MamaPaywallModal } from './MamaPaywallModal';
import { ProfileDrawerContent } from './ProfileDrawerContent';
import { PwaInstallChip } from './PwaInstallChip';
import { RollRevealModal } from './RollRevealModal';
import { VisionScanModal } from './VisionScanModal';
import styles from './FeedApp.module.css';

interface FeedAppProps {
  goals: GoalOption[];
  initialGoal: GoalId;
  initialPeriod?: MealPeriod;
  initialCountry: string;
  initialCountryExplicit?: boolean;
  initialFocusQuery?: string;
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
  seenVideoIds?: string[];
  hasCompletedTour: boolean;
  pantryItems?: PantryItemRecord[];
  savedMeals: { key: string; meal: MealItem; goalLabel: string }[];
  plannedMeals?: PlannedMeal[];
  checkedMarketKeys?: string[];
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

const MOBILE_PERIOD_OPTIONS: { id: Exclude<MealPeriod, 'all'>; label: string }[] = [
  { id: 'morning', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'late_night', label: 'Late Night' },
];

function getCurrentTimePeriod(): Exclude<MealPeriod, 'all'> {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 22) return 'dinner';
  return 'late_night';
}

function SmallGoalIcon({ goal }: { goal: GoalId }) {
  const color = '#D9E5C3';
  if (goal === 'muscle_gym') return <Dumbbell size={12.5} color={color} />;
  if (goal === 'curves_glutes') return <PersonStanding size={13.5} color={color} />;
  if (goal === 'reduce_weight') return <Leaf size={12.5} color={color} />;
  if (goal === 'clear_skin') return <Droplets size={12.5} color={color} />;
  if (goal === 'add_weight') return <Utensils size={12.5} color={color} />;
  return <Activity size={12.5} color={color} />;
}

function SmallPeriodIcon({ id, active }: { id: Exclude<MealPeriod, 'all'>; active: boolean }) {
  const color = active ? '#181B15' : '#F8F5EF';
  if (id === 'morning') return <Sun size={14.5} color={color} />;
  if (id === 'lunch') return <CloudSun size={14.5} color={color} />;
  if (id === 'dinner') return <Flame size={14.5} color={color} />;
  return <Moon size={14.5} color={color} />;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function dateKeyForOffset(offsetDays: number) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function readableWebDate(dk: string) {
  if (dk === todayKey()) return 'Tonight';
  if (dk === dateKeyForOffset(1)) return 'Tomorrow';
  const [y, m, d] = dk.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return dk;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function getWebSmartOrderGuide(meal: MealItem, goal: GoalId, goalLabel: string) {
  const text = `${meal.title} ${meal.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
  const hasFish = /fish|salmon|croaker|catfish|tuna|shrimp|prawn/.test(text);
  const hasMeat = /chicken|turkey|beef|steak|suya|meat/.test(text);
  const proteinAsk = hasFish
    ? 'grilled or peppered fish'
    : hasMeat
    ? 'grilled or roasted protein'
    : 'an extra egg or grilled protein side';

  if (goal === 'muscle_gym') {
    return {
      boost: `+34% toward ${goalLabel} · zero kitchen cleanup`,
      headline: 'Ordering delivery or eating out? Lock in clean muscle recovery:',
      ask: `Ask for double ${proteinAsk} and keep heavy sauces lightly dressed on the side.`,
      pair: 'Pair with rice, yam, or plantain + water for clean post-workout energy.',
    };
  }
  if (goal === 'clear_skin') {
    return {
      boost: `+34% toward ${goalLabel} · skin-calm order`,
      headline: 'Ordering delivery tonight? Keep it glow-friendly and low-grease:',
      ask: `Choose ${proteinAsk} (not deep-fried) with light oil and extra greens or avocado.`,
      pair: 'Swap sugary soda for water or unsweetened tea to avoid sugar breakout spikes.',
    };
  }
  if (goal === 'reduce_weight') {
    return {
      boost: `+34% toward ${goalLabel} · zero guilt`,
      headline: 'Ordering out? Simple tweaks to stay lean & debloated:',
      ask: `Ask for ${proteinAsk} with sauce/oil on the side and extra veggies or slaw.`,
      pair: 'Drink water first and save half the heavy starch if the portion is oversized.',
    };
  }
  if (goal === 'curves_glutes') {
    return {
      boost: `+34% toward ${goalLabel} · delivery friendly`,
      headline: 'Ordering out tonight? Keep your curves & glute fuel clean:',
      ask: `Order ${proteinAsk} with a full slow-carb side (rice, plantain, sweet potato, or beans).`,
      pair: 'Skip empty sugary drinks so every calorie feeds real shape and recovery.',
    };
  }
  return {
    boost: `+34% toward ${goalLabel} · cook or order, both count`,
    headline: 'Ordering delivery or grabbing this outside? Order smart in 5 seconds:',
    ask: `Go for ${proteinAsk} with balanced greens and carbs so your energy stays steady.`,
    pair: 'Pair with water and snap your plate when it arrives to log your streak.',
  };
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
  initialPeriod = 'all',
  initialCountry,
  initialCountryExplicit = false,
  initialFocusQuery,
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
  const [period, setPeriod] = useState<MealPeriod>(initialPeriod);
  const [prefs, setPrefs] = useState<KitchenPassPrefs>(() =>
    buildPrefsForCountry(initialCountry)
  );
  const [countryCustomized, setCountryCustomized] = useState(false);
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [seenVideoIds, setSeenVideoIds] = useState<string[]>([]);
  const seenVideoIdsRef = useRef<string[]>([]);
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

  // Camera-First Home Stage (Step 2): default landing screen on `/` unless deep-linked to a specific dish
  const [cameraHomeOpen] = useState<boolean>(() => !initialDishId);
  const [serverScansUsed, setServerScansUsed] = useState<number>(0);
  const rejectedRollIdsRef = useRef<Set<string>>(new Set());
  const rollBudgetCapRef = useRef<number | undefined>(undefined);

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
  const [pantryItems, setPantryItems] = useState<PantryItemRecord[]>([]);
  const [plannedMeals, setPlannedMeals] = useState<PlannedMeal[]>([]);
  const [checkedMarketKeys, setCheckedMarketKeys] = useState<string[]>([]);
  const [savedSubTab, setSavedSubTab] = useState<'plates' | 'market'>('plates');
  const [recipeViewMode, setRecipeViewMode] = useState<'home' | 'outside'>('home');
  const [plateHistory, setPlateHistory] = useState<PlateLog[]>([]);
  const [dailyUsage, setDailyUsage] = useState<{ dateKey: string; chats: number; scans: number }>({
    dateKey: todayKey(),
    chats: 0,
    scans: 0,
  });

  const [liveVideos, setLiveVideos] = useState<Record<string, LiveVideoData[]>>({});
  const [videoStatus, setVideoStatus] = useState<
    Record<string, 'loading' | 'ready' | 'failed'>
  >({});
  const [videoErrorReason, setVideoErrorReason] = useState<Record<string, string>>({});
  const [getAppOpen, setGetAppOpen] = useState(false);
  const fetchedVideoKeysRef = useRef<Record<string, boolean>>({});
  const videoQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pullStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [pullDistance, setPullDistance] = useState(0);
  const [savedSearch, setSavedSearch] = useState('');
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [switchingLabel, setSwitchingLabel] = useState<string | null>(null);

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

  // Keep document background dark while on the feed so iOS Home Screen never shows a cream strip at bottom
  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.backgroundColor = '#0F120D';
    document.body.style.backgroundColor = '#0F120D';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  // Hydrate persisted state + auto-detect visitor country + pull fresh live OpenRouter AI meals
  useEffect(() => {
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
      let completedTour = false;
      let loadedSeen: string[] = [];
      let effectivePrefs = buildPrefsForCountry(
        initialCountryExplicit ? initialCountry : detectBrowserCountry(initialCountry)
      );
      let hasExplicitCountry = initialCountryExplicit;

      try {
        const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredState> & {
            chatUsage?: { dateKey: string; count: number };
          };
          if (typeof parsed.muted === 'boolean') setMuted(parsed.muted);
          hasExplicitCountry = initialCountryExplicit || Boolean(parsed.countryCustomized);
          if (parsed.prefs && typeof parsed.prefs === 'object') {
            if (initialCountryExplicit) {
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
            } else if (hasExplicitCountry) {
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
          if (Array.isArray(parsed.seenVideoIds)) {
            const loadedVids = parsed.seenVideoIds
              .map((v) => String(v || '').trim())
              .filter(Boolean)
              .slice(-80);
            seenVideoIdsRef.current = loadedVids;
            setSeenVideoIds(loadedVids);
          }
          if (Array.isArray(parsed.savedMeals)) setSavedMeals(parsed.savedMeals.slice(-80));
          if (Array.isArray(parsed.pantryItems)) setPantryItems(parsed.pantryItems.slice(0, 60));
          if (Array.isArray(parsed.plannedMeals)) {
            const minDate = dateKeyForOffset(-14);
            setPlannedMeals(
              parsed.plannedMeals
                .filter((pm) => pm && pm.title && pm.dateKey >= minDate)
                .slice(-40)
            );
          }
          if (Array.isArray(parsed.checkedMarketKeys)) {
            setCheckedMarketKeys(parsed.checkedMarketKeys.slice(-80));
          }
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

      if (!completedTour && !initialDishId && !initialFocusQuery && !cameraHomeOpen) {
        setTourIdx(0);
      }

      // Immediate rotation of SSR starter list so previously seen titles sink to the bottom
      if (!initialDishId && !initialFocusQuery && loadedSeen.length > 0) {
        setRawMeals((prev) => {
          if (prev.length <= 1) return prev;
          const seenSet = new Set(loadedSeen.map((s) => s.toLowerCase()));
          const unseen = prev.filter((m) => !seenSet.has(m.title.toLowerCase()));
          const seen = prev.filter((m) => seenSet.has(m.title.toLowerCase()));
          return unseen.length > 0 ? [...unseen, ...seen] : prev;
        });
      }

      setHydrated(true);

      // Hydrate fresh live OpenRouter AI meals only when feed stage is active (not on Camera-First Home)
      if (!initialDishId && !initialFocusQuery && !cameraHomeOpen) {
        const qs = new URLSearchParams({
          goal: initialGoal,
          period: initialPeriod,
          country: effectivePrefs.country,
          cuisine: effectivePrefs.cuisineAnchor,
          gear: effectivePrefs.cookingGear,
          time: String(effectivePrefs.timeLimitMinutes),
          staples: (effectivePrefs.favoriteStaples || []).join(','),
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
  }, [
    initialCountry,
    initialCountryExplicit,
    initialDishId,
    initialFocusQuery,
    initialGoal,
    initialPeriod,
  ]);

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
        seenVideoIds,
        hasCompletedTour: tourIdx === -1,
        pantryItems,
        savedMeals,
        plannedMeals,
        checkedMarketKeys,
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
    seenVideoIds,
    tourIdx,
    pantryItems,
    savedMeals,
    plannedMeals,
    checkedMarketKeys,
    plateHistory,
    dailyUsage,
  ]);

  // Unified persistent storage pull for BOTH guests (mama_guest_id) and signed-in accounts
  useEffect(() => {
    fetch('/api/sync/state')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            actor?: {
              isGuest?: boolean;
              country?: string;
              currencyCode?: string;
              currencySymbol?: string;
              weeklyBudget?: number;
              spentThisWeek?: number;
              scansUsed?: number;
              isPro?: boolean;
            };
            tasteProfile?: {
              cookingGear?: string;
              timeLimitMinutes?: number;
              cuisineAnchor?: string;
              dietaryRestrictions?: string[];
            } | null;
            pantry?: PantryItemRecord[];
            calendar?: CalendarEntryRecord[];
            savedMeals?: Array<{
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
          const u = data?.actor;
          const tp = data?.tasteProfile;
          if (!u) return;

          if (!u.isGuest || tp) {
            if (u.country && !u.isGuest) setCountryCustomized(true);
            setPrefs((prev) => ({
              ...prev,
              ...(!u.isGuest && u.country ? { country: u.country } : {}),
              ...(!u.isGuest && u.currencyCode ? { currencyCode: u.currencyCode } : {}),
              ...(!u.isGuest && u.currencySymbol ? { currencySymbol: u.currencySymbol } : {}),
              ...(typeof u.weeklyBudget === 'number' && u.weeklyBudget > 0 && !u.isGuest
                ? { weeklyBudget: u.weeklyBudget }
                : {}),
              ...(typeof u.spentThisWeek === 'number' && u.spentThisWeek > 0
                ? { spentThisWeek: u.spentThisWeek }
                : {}),
              ...(typeof u.isPro === 'boolean' && u.isPro ? { isPro: true } : {}),
              ...(tp?.cuisineAnchor === 'african_caribbean' ||
              tp?.cuisineAnchor === 'weeknight_comfort' ||
              tp?.cuisineAnchor === 'global'
                ? { cuisineAnchor: tp.cuisineAnchor }
                : {}),
              ...(tp?.dietaryRestrictions?.length
                ? { dietaryRestrictions: tp.dietaryRestrictions }
                : {}),
            }));
          }

          if (typeof u.scansUsed === 'number' && u.scansUsed >= 0) {
            setServerScansUsed(u.scansUsed);
            if (u.scansUsed > 0) {
              const curKey = todayKey();
              setDailyUsage((prev) => {
                const base =
                  prev.dateKey === curKey ? prev : { dateKey: curKey, chats: 0, scans: 0 };
                return { ...base, scans: Math.max(base.scans, u.scansUsed!) };
              });
            }
          }

          if (Array.isArray(data?.pantry) && data.pantry.length > 0) {
            setPantryItems((prev) => {
              const seen = new Set(prev.map((p) => p.name.toLowerCase()));
              const merged = [...prev];
              for (const item of data.pantry!) {
                if (item?.name && !seen.has(item.name.toLowerCase())) {
                  seen.add(item.name.toLowerCase());
                  merged.push(item);
                }
              }
              return merged;
            });
          }

          if (Array.isArray(data?.calendar) && data.calendar.length > 0) {
            const serverPlanned = data.calendar.filter((c) => c.status === 'planned');
            const serverLogged = data.calendar.filter(
              (c) => c.status === 'cooked' || c.status === 'ordered'
            );

            if (serverPlanned.length > 0) {
              setPlannedMeals((prev) => {
                const seen = new Set(
                  prev.map((p) => `${p.dateKey}::${p.title.toLowerCase()}`)
                );
                const merged = [...prev];
                for (const c of serverPlanned) {
                  const key = `${c.dateKey}::${c.dishTitle.toLowerCase()}`;
                  if (seen.has(key)) continue;
                  seen.add(key);
                  merged.push({
                    id: c.id,
                    dateKey: c.dateKey,
                    mealId: c.mealId || c.id,
                    title: c.dishTitle,
                    mode: c.source === 'outside' ? 'outside' : 'home',
                    timeMinutes: c.cookTimeMinutes || 15,
                    ingredients: Array.isArray(c.ingredients)
                      ? c.ingredients
                      : [['Ingredients', '1 serving']],
                    addedAt: c.createdAt ? new Date(c.createdAt).getTime() : Date.now(),
                  });
                }
                return merged.slice(-40);
              });
            }

            if (serverLogged.length > 0) {
              setPlateHistory((prev) => {
                const seen = new Set(
                  prev.map((p) => `${p.dateKey}::${p.dishName.toLowerCase()}`)
                );
                const merged = [...prev];
                for (const c of serverLogged) {
                  const key = `${c.dateKey}::${c.dishTitle.toLowerCase()}`;
                  if (seen.has(key)) continue;
                  seen.add(key);
                  merged.push({
                    id: c.id,
                    dishName: c.dishTitle,
                    verdictTag: c.verdictTag || 'Logged Plate',
                    goalDelta: c.goalDelta || 34,
                    dateKey: c.dateKey,
                    source: c.source === 'outside' ? 'outside' : 'home',
                  });
                }
                return merged.slice(-260);
              });
            }
          }

          if (Array.isArray(data?.savedMeals) && data.savedMeals.length > 0) {
            setSavedMeals((prev) => {
              const existingTitles = new Set(prev.map((p) => p.meal.title.toLowerCase()));
              const merged = [...prev];
              for (const sm of data.savedMeals!) {
                if (!sm.title || existingTitles.has(sm.title.toLowerCase())) continue;
                existingTitles.add(sm.title.toLowerCase());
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
                    steps:
                      Array.isArray(sm.recipeSteps) && sm.recipeSteps.length
                        ? sm.recipeSteps
                        : ['Cook gently until tender.'],
                  },
                });
              }
              return merged;
            });
          }
        }
      )
      .catch(() => {});
  }, [user?.id]);

  // Track seen dish & active video ID as user watches so refreshes rotate to unseen videos
  const activeWebVideoId = activeMeal
    ? liveVideos[`${activeMeal.id}::${goal}`]?.[0]?.id
    : undefined;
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
      if (activeWebVideoId) {
        setSeenVideoIds((prev) => {
          if (prev[prev.length - 1] === activeWebVideoId) return prev;
          const next = [...prev.filter((id) => id !== activeWebVideoId), activeWebVideoId].slice(
            -80
          );
          seenVideoIdsRef.current = next;
          return next;
        });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [hydrated, activeMeal, activeWebVideoId]);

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
  const isModalBlockingVideo = Boolean(
    cameraHomeOpen || scanOpen || pickCandidate || celebration || paywallReason
  );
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

  // Sequentially fetch live TikTok clip + alternates (active card FIRST, then 1 ahead)
  // Prevents RapidAPI 1 req/sec burst 429s and automatically retries transient failures
  const requestLiveVideo = useCallback(
    (meal: MealItem, forceRefresh = false) => {
      const cacheKey = `${meal.id}::${goal}`;
      if (!forceRefresh && fetchedVideoKeysRef.current[cacheKey]) return;
      fetchedVideoKeysRef.current[cacheKey] = true;

      setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'loading' }));
      setVideoErrorReason((prev) => {
        if (!(cacheKey in prev)) return prev;
        const copy = { ...prev };
        delete copy[cacheKey];
        return copy;
      });

      const run = async () => {
        try {
          const r = await fetch('/api/video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dish: meal.title,
              goal,
              forceRefresh,
              excludeIds: seenVideoIdsRef.current.slice(-60),
            }),
          });
          const json = (r.ok ? await r.json() : null) as {
            success?: boolean;
            video?: LiveVideoData;
            alternates?: LiveVideoData[];
            reason?: string;
          } | null;

          if (json?.success && json.video?.streamUrl) {
            setLiveVideos((prev) => ({
              ...prev,
              [cacheKey]: [
                json.video!,
                ...(Array.isArray(json.alternates) ? json.alternates : []),
              ],
            }));
            setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'ready' }));
          } else {
            const reason = json?.reason || 'unavailable';
            setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'failed' }));
            setVideoErrorReason((prev) => ({ ...prev, [cacheKey]: reason }));
            // Allow transient failures (rate_limited / unavailable) to retry on revisit
            if (reason !== 'quota_exceeded') {
              delete fetchedVideoKeysRef.current[cacheKey];
            }
          }
        } catch {
          setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'failed' }));
          setVideoErrorReason((prev) => ({ ...prev, [cacheKey]: 'unavailable' }));
          delete fetchedVideoKeysRef.current[cacheKey];
        }
      };

      videoQueueRef.current = videoQueueRef.current.then(run, run);
    },
    [goal]
  );

  useEffect(() => {
    if (cameraHomeOpen) return;
    const active = meals[safeIndex];
    if (active) requestLiveVideo(active, false);
    const next = meals[safeIndex + 1];
    if (next) requestLiveVideo(next, false);
  }, [cameraHomeOpen, meals, safeIndex, requestLiveVideo]);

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

  const getStreakStatus = useCallback(() => {
    const logged = new Set(plateHistory.map((p) => p.dateKey));
    if (logged.size === 0) {
      return { streak: 0, shieldUsedDate: null as string | null };
    }
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    const cur = new Date();
    const sevenAgo = dateKeyForOffset(-7);
    let shieldUsedDate: string | null = null;

    if (!logged.has(fmt(cur))) {
      cur.setDate(cur.getDate() - 1);
      const yKey = fmt(cur);
      if (!logged.has(yKey)) {
        const twoAgo = new Date(cur);
        twoAgo.setDate(twoAgo.getDate() - 1);
        if (logged.has(fmt(twoAgo)) && yKey >= sevenAgo) {
          shieldUsedDate = yKey;
          cur.setDate(cur.getDate() - 1);
        } else {
          return { streak: 0, shieldUsedDate: null as string | null };
        }
      }
    }

    let s = 0;
    while (true) {
      const k = fmt(cur);
      if (logged.has(k)) {
        s += 1;
        cur.setDate(cur.getDate() - 1);
        continue;
      }
      if (!shieldUsedDate && k >= sevenAgo) {
        const prev = new Date(cur);
        prev.setDate(prev.getDate() - 1);
        if (logged.has(fmt(prev))) {
          shieldUsedDate = k;
          cur.setDate(cur.getDate() - 1);
          continue;
        }
      }
      break;
    }
    return { streak: s, shieldUsedDate };
  }, [plateHistory]);

  const todayPct = getDatePct(todayKey());
  const streakInfo = getStreakStatus();
  const streak = streakInfo.streak;

  const weeklyScorecard = useMemo(() => {
    const startKey = dateKeyForOffset(-6);
    const weekPlates = plateHistory.filter((p) => p.dateKey >= startKey);
    const activeDays = new Set(weekPlates.map((p) => p.dateKey));
    let homeCount = 0;
    let outsideCount = 0;
    for (const p of weekPlates) {
      if (p.source === 'outside') outsideCount += 1;
      else homeCount += 1;
    }
    let sumPct = 0;
    activeDays.forEach((dk) => {
      sumPct += getDatePct(dk);
    });
    const avgPct = activeDays.size > 0 ? sumPct / activeDays.size : 0;
    const score =
      weekPlates.length === 0
        ? 0
        : Math.min(100, Math.max(24, Math.min(55, activeDays.size * 10) + Math.round(avgPct * 0.45)));
    return {
      score,
      activeDays: activeDays.size,
      homeCount,
      outsideCount,
      shieldUsedDate: streakInfo.shieldUsedDate,
    };
  }, [plateHistory, getDatePct, streakInfo.shieldUsedDate]);

  const upcomingPlans = useMemo(() => {
    const tk = todayKey();
    return plannedMeals
      .filter((p) => p.dateKey >= tk)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.addedAt - b.addedAt);
  }, [plannedMeals]);

  const marketListItems = useMemo(() => {
    const inputs = [
      ...savedMeals.map((s) => ({ title: s.meal.title, ingredients: s.meal.ingredients })),
      ...upcomingPlans
        .filter((p) => p.mode === 'home')
        .map((p) => ({ title: p.title, ingredients: p.ingredients })),
    ];
    return buildWebSmartMarketList(inputs, prefs.favoriteStaples || ['Eggs', 'Chicken', 'Fish']);
  }, [savedMeals, upcomingPlans, prefs.favoriteStaples]);

  // Check meal-time scheduled Web Push / SW nudges while notifications are enabled
  useEffect(() => {
    if (!hydrated || !prefs.notificationsEnabled) return;
    const remaining = Math.max(0, (prefs.weeklyBudget || 0) - (prefs.spentThisWeek || 0));
    const check = () =>
      checkAndFireScheduledWebNudge({
        enabled: Boolean(prefs.notificationsEnabled),
        countryId: prefs.country,
        remainingBudget: remaining,
        stapleItem: prefs.favoriteStaples?.[0] || 'eggs',
        todayPct,
      });
    check();
    const interval = setInterval(check, 60_000 * 5);
    return () => clearInterval(interval);
  }, [
    hydrated,
    prefs.notificationsEnabled,
    prefs.country,
    prefs.weeklyBudget,
    prefs.spentThisWeek,
    prefs.favoriteStaples,
    todayPct,
  ]);

  const loadFeed = useCallback(
    async (
      nextGoal: GoalId,
      nextPeriod: MealPeriod,
      opts?: {
        prefsOverride?: KitchenPassPrefs;
        extraExclude?: string[];
        silentEcho?: boolean;
        veilLabel?: string;
      }
    ) => {
      const activePrefs = opts?.prefsOverride || prefs;
      const excludePool = Array.from(
        new Set([...(opts?.extraExclude || []), ...seenTitles])
      ).slice(-26);
      const nextGoalLabel = goals.find((g) => g.id === nextGoal)?.label ?? 'Daily Energy';
      const nextPeriodLabel =
        PERIOD_OPTIONS.find((p) => p.id === nextPeriod)?.label ?? 'All';
      setGoal(nextGoal);
      setPeriod(nextPeriod);
      setPopoverOpen(false);
      setPeriodMenuOpen(false);
      setPausedIdx(null);
      setFeedLoading(true);
      setSwitchingLabel(
        opts?.veilLabel ||
          (nextPeriod !== period && nextPeriod !== 'all'
            ? `Switching to ${nextPeriodLabel}...`
            : `Tuning to ${nextGoalLabel}...`)
      );
      advanceTourIf('goal');
      try {
        const qs = new URLSearchParams({
          goal: nextGoal,
          period: nextPeriod,
          country: activePrefs.country,
          cuisine: activePrefs.cuisineAnchor,
          gear: activePrefs.cookingGear,
          time: String(activePrefs.timeLimitMinutes),
          staples: (activePrefs.favoriteStaples || []).join(','),
          diet: (activePrefs.dietaryRestrictions || []).join(','),
          exclude: excludePool.join('|'),
        });
        const res = await fetch(`/api/feed?${qs.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as { meals?: MealItem[]; liveCount?: number };
        if (Array.isArray(json.meals) && json.meals.length > 0) {
          // Rotate cached multi-clip pools past already-seen video IDs so revisiting a dish shows a fresh video!
          const seenSet = new Set(seenVideoIdsRef.current);
          setLiveVideos((prev) => {
            const nextMap: Record<string, LiveVideoData[]> = {};
            for (const [k, list] of Object.entries(prev)) {
              const unseen = list.filter((v) => !v.id || !seenSet.has(v.id));
              if (unseen.length > 0) {
                const seenPart = list.filter((v) => v.id && seenSet.has(v.id));
                nextMap[k] = [...unseen, ...seenPart];
              } else {
                // Exhausted local pool for this dish: clear fetched flag so requestLiveVideo asks server for unseen/next-page clips
                delete fetchedVideoKeysRef.current[k];
              }
            }
            return nextMap;
          });
          setRawMeals(json.meals);
          setActiveIndex(0);
          if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
          if (!opts?.silentEcho) {
            flashEcho(
              nextPeriod === 'all'
                ? `Tuned to ${nextGoalLabel}`
                : `${nextGoalLabel} · ${nextPeriodLabel}`
            );
          }
        }
      } catch {
        showToast('Could not refresh feed');
      } finally {
        setFeedLoading(false);
        setSwitchingLabel(null);
      }
    },
    [prefs, period, seenTitles, goals, showToast, flashEcho, advanceTourIf]
  );

  const updatePrefs = useCallback(
    (patch: Partial<KitchenPassPrefs>) => {
      if (patch.country !== undefined) {
        setCountryCustomized(true);
      }
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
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
            spentThisWeek: next.spentThisWeek ?? 0,
            cookingGear: next.cookingGear,
            timeLimitMinutes: next.timeLimitMinutes,
            cuisineAnchor: next.cuisineAnchor,
            dietaryRestrictions: next.dietaryRestrictions,
            bodyGoal: goal,
          }),
        }).catch(() => {});
        const shouldReloadFeed =
          (patch.country && patch.country !== prev.country) ||
          (patch.cuisineAnchor && patch.cuisineAnchor !== prev.cuisineAnchor) ||
          (patch.cookingGear && patch.cookingGear !== prev.cookingGear) ||
          (patch.timeLimitMinutes && patch.timeLimitMinutes !== prev.timeLimitMinutes);
        if (shouldReloadFeed) {
          setTimeout(() => {
            void loadFeed(goal, period, { prefsOverride: next });
          }, 0);
        }
        return next;
      });
    },
    [goal, period, loadFeed]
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
          cookingGear: prefs.cookingGear,
          timeLimitMinutes: prefs.timeLimitMinutes,
          favoriteStaples: prefs.favoriteStaples,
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
        setPeriodMenuOpen(false);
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
      fetch(`/api/sync/saved-meals?id=${encodeURIComponent(meal.id)}`, {
        method: 'DELETE',
      }).catch(() => {});
    } else {
      setSavedMeals((prev) => [...prev, { key, meal, goalLabel }]);
      showToast('Saved');
      setMamaHappy(true);
      setTimeout(() => setMamaHappy(false), 1800);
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

  function hideDish(meal: MealItem) {
    updatePrefs({
      neverShowDishes: Array.from(new Set([...prefs.neverShowDishes, meal.title])),
    });
    setActiveSheet((cur) => (cur === 'recipe' ? null : cur));
    flashEcho(`Hidden ${meal.title}`, meal.title);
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

  function recordPlateAndCelebrate(
    dishName: string,
    verdictTag: string,
    delta: number,
    mealId?: string,
    estCostUsd?: number,
    source: 'home' | 'outside' = 'home'
  ) {
    const beforePct = getDatePct(todayKey());
    const afterPct = Math.min(100, beforePct + delta);
    const matchedCostUsd =
      typeof estCostUsd === 'number'
        ? estCostUsd
        : meals.find((m) => m.id === mealId || m.title === dishName)?.estCostUsd ?? 2.6;
    const localCost = convertMealCostNumeric(matchedCostUsd, prefs.country);
    const resolvedVerdict = source === 'outside' ? `Smart Order · ${verdictTag}` : verdictTag;
    const dateKey = todayKey();

    setPlateHistory((prev) => [
      ...prev,
      {
        id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        dishName,
        verdictTag: resolvedVerdict,
        goalDelta: delta,
        dateKey,
        source,
      },
    ]);
    updatePrefs({
      spentThisWeek: Number(((prefs.spentThisWeek || 0) + localCost).toFixed(2)),
    });
    setMamaHappy(true);
    setTimeout(() => setMamaHappy(false), 2400);
    setActiveSheet(null);
    setCelebration({ dishTitle: dishName, beforePct, afterPct });

    fetch('/api/sync/decisions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dishId: mealId || `log-${Date.now()}`,
        dishTitle: dishName,
        action: 'cooked',
        mealCost: localCost,
      }),
    }).catch(() => {});

    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        calendarEntry: {
          dateKey,
          mealId: mealId || null,
          dishTitle: dishName,
          status: source === 'outside' ? 'ordered' : 'cooked',
          source,
          goalDelta: delta,
          verdictTag: resolvedVerdict,
        },
      }),
    }).catch(() => {});
  }

  function openPickDice(maxMealBudgetLocal?: number) {
    advanceTourIf('pick');
    if (!meals.length) return;

    if (typeof maxMealBudgetLocal === 'number' && maxMealBudgetLocal > 0) {
      rollBudgetCapRef.current = maxMealBudgetLocal;
    }
    const activeCap = rollBudgetCapRef.current;

    if (pickCandidate) {
      rejectedRollIdsRef.current.add(pickCandidate.id);
    }

    let pool = meals.filter((m) => !rejectedRollIdsRef.current.has(m.id));
    if (pool.length === 0) {
      rejectedRollIdsRef.current.clear();
      pool = pickCandidate && meals.length > 1 ? meals.filter((m) => m.id !== pickCandidate.id) : [...meals];
    }

    if (typeof activeCap === 'number' && activeCap > 0) {
      const affordable = pool.filter(
        (m) => convertMealCostNumeric(m.estCostUsd, prefs.country) <= activeCap
      );
      if (affordable.length > 0) {
        pool = affordable;
      } else {
        pool = [...pool].sort((a, b) => a.estCostUsd - b.estCostUsd).slice(0, 3);
      }
    }

    if (pantryItems.length > 0) {
      const lowers = pantryItems
        .map((p) => p.name.trim().toLowerCase())
        .filter((n) => n.length >= 3);
      const withHits = pool
        .map((m) => {
          const blob = `${m.title} ${m.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
          const hits = lowers.filter((k) => blob.includes(k)).length;
          return { meal: m, hits };
        })
        .filter((x) => x.hits > 0)
        .sort((a, b) => b.hits - a.hits);

      if (withHits.length > 0) {
        const topTier = withHits.slice(0, Math.min(4, withHits.length));
        const chosen = topTier[Math.floor(Math.random() * topTier.length)].meal;
        setPickCandidate(chosen);
        return;
      }
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)] || meals[0];
    setPickCandidate(chosen);
    if (!cameraHomeOpen) {
      void loadMoreMeal();
    }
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

  function planMealOnWeb(
    meal: MealItem,
    targetDateKey: string,
    mode: 'home' | 'outside' = 'home'
  ) {
    setPlannedMeals((prev) => {
      const existing = prev.find(
        (p) => p.dateKey === targetDateKey && p.title.toLowerCase() === meal.title.toLowerCase()
      );
      if (existing) {
        return prev.map((p) => (p.id === existing.id ? { ...p, mode } : p));
      }
      return [
        ...prev,
        {
          id: `wplan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          dateKey: targetDateKey,
          mealId: meal.id,
          title: meal.title,
          mode,
          timeMinutes: meal.time,
          ingredients: meal.ingredients,
          addedAt: Date.now(),
        },
      ].slice(-40);
    });
    showToast(`Planned for ${readableWebDate(targetDateKey)}`);
    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        calendarEntry: {
          dateKey: targetDateKey,
          mealId: meal.id,
          dishTitle: meal.title,
          status: 'planned',
          source: mode,
          cookTimeMinutes: meal.time,
          ingredients: meal.ingredients,
        },
      }),
    }).catch(() => {});
  }

  function openRecipeFor(meal: MealItem) {
    advanceTourIf('recipe');
    setSheetMeal(meal);
    setPortions(1);
    setRecipeViewMode('home');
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
    const staples = (prefs.favoriteStaples || []).slice(0, 2);
    const staplesNote = staples.length ? ` using your ${staples.join(' & ')}` : '';
    setMamaQuickReplies([
      'Order this smart',
      'Swap missing item',
      '12-min meal with my staples',
      'My weekly score',
    ]);
    setMamaThread([
      {
        role: 'mama',
        text: target
          ? todayPct > 0
            ? `You're at ${todayPct}% for ${goalLabel} today (${streak}d streak). Cooking ${target.title}${staplesNote} or ordering out smart tonight?`
            : `Watching ${target.title} for ${goalLabel}${streak > 0 ? ` · ${streak}d streak` : ''}. Want a quick home swap${staplesNote} or how to order this smart?`
          : `You're at ${todayPct}% toward ${goalLabel} today — cooking fast${staplesNote} or ordering delivery smart?`,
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
    const cacheKey = `${meal.id}::${goal}`;
    const live = liveVideos[cacheKey]?.[0];
    const poster = live?.coverUrl || meal.poster;
    const video = live?.streamUrl || meal.video;
    const qs = new URLSearchParams({
      goal,
      dish: meal.id,
      t: meal.title,
      m: String(meal.time),
      tag: meal.tag,
    });
    if (poster) qs.set('img', poster);
    if (video) qs.set('vid', video);
    return `${window.location.origin}/?${qs.toString()}`;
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
  const effectiveScansUsed = Math.max(serverScansUsed, curUsage.scans);
  const chatsLeft = Math.max(0, FREE_DAILY_CHATS - curUsage.chats);
  const scansLeft = Math.max(0, FREE_DAILY_SCANS - effectiveScansUsed);

  const activeTourStep =
    hydrated &&
    !cameraHomeOpen &&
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
          onClick={() => {
            if (activeSheet) {
              setActiveSheet(null);
            } else if (!feedLoading) {
              void loadFeed(goal, period, {
                extraExclude: rawMeals.slice(0, 8).map((m) => m.title),
              });
            }
          }}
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

          <button
            type="button"
            className={styles.sideNavBtn}
            onClick={() => setGetAppOpen(true)}
          >
            <Smartphone size={19} />
            <span className={styles.sideLabel}>Get App</span>
          </button>

          <div className={styles.sideLegal}>
            <Link href="/explore">Explore</Link>
            <span>·</span>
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
        {/* 1-for-1 Mobile Top Smoked-Glass Bar matching 01_YourDailyEdit.tsx */}
        <header className={styles.mobileTopBar}>
          <div className={styles.mobileTopLeft}>
            {/* Pill 1: Meal Period Dropdown ([Breakfast/Lunch/Dinner ▾]) */}
            <button
              type="button"
              className={`${styles.glassPill} ${periodMenuOpen ? styles.glassPillActive : ''}`}
              onClick={() => {
                setPopoverOpen(false);
                setPeriodMenuOpen((v) => !v);
              }}
            >
              <span className={styles.glassPillText}>
                {
                  MOBILE_PERIOD_OPTIONS.find(
                    (p) => p.id === (period === 'all' ? getCurrentTimePeriod() : period)
                  )?.label || 'Dinner'
                }
              </span>
              {periodMenuOpen ? (
                <ChevronUp size={12} style={{ position: 'relative', zIndex: 1, opacity: 0.85 }} />
              ) : (
                <ChevronDown size={12} style={{ position: 'relative', zIndex: 1, opacity: 0.85 }} />
              )}
            </button>

            {/* Pill 2: Goal Meter Pill ([Icon ShortGoal · % ▾]) */}
            <button
              type="button"
              data-tour="goal-mobile"
              className={`${styles.glassPill} ${popoverOpen ? styles.glassPillActive : ''}`}
              onClick={() => {
                advanceTourIf('goal');
                setPeriodMenuOpen(false);
                setPopoverOpen((v) => !v);
              }}
            >
              <span className={styles.goalFill} style={{ width: `${todayPct}%` }} />
              <span
                style={{
                  position: 'relative',
                  zIndex: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <SmallGoalIcon goal={goal} />
              </span>
              <span
                className={styles.glassPillText}
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {goalObj?.shortLabel || goalLabel}
                {todayPct > 0 ? ` · ${todayPct}%` : ''}
              </span>
              {popoverOpen ? (
                <ChevronUp size={12} style={{ position: 'relative', zIndex: 1, opacity: 0.8 }} />
              ) : (
                <ChevronDown size={12} style={{ position: 'relative', zIndex: 1, opacity: 0.8 }} />
              )}
            </button>
          </div>

          <div className={styles.mobileTopRight}>
            {/* Get App icon visible right on mobile web view */}
            <button
              type="button"
              className={styles.glassCircle}
              aria-label="Get Mama Dish App"
              title="Get Mama Dish App"
              onClick={() => setGetAppOpen(true)}
            >
              <Smartphone size={14} />
            </button>

            <button
              type="button"
              className={savedMeals.length > 0 ? styles.glassPill : styles.glassCircle}
              aria-label="Saved plates"
              style={
                savedMeals.length > 0
                  ? { padding: '0 9px', gap: 4, height: 34 }
                  : undefined
              }
              onClick={() => setActiveSheet((c) => (c === 'saved' ? null : 'saved'))}
            >
              <Heart
                size={14}
                fill={savedMeals.length > 0 ? '#F87171' : 'none'}
                color={savedMeals.length > 0 ? '#F87171' : '#FFFCF7'}
              />
              {savedMeals.length > 0 && (
                <span style={{ fontSize: 12, fontWeight: 800 }}>{savedMeals.length}</span>
              )}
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

        {/* Small non-blocking PWA Install ("Install" on Android / "Add to Home Screen" on iOS), vanishes once installed */}
        {!popoverOpen &&
          !periodMenuOpen &&
          !activeSheet &&
          !authModalStep &&
          !scanOpen &&
          !pickCandidate &&
          !celebration &&
          !paywallReason && (
            <div className={styles.installChipAnchor}>
              <PwaInstallChip />
            </div>
          )}

        {/* 1-for-1 Meal Period Dropdown matching mobile 01_YourDailyEdit.tsx */}
        {periodMenuOpen && (
          <div className={styles.periodDropdown}>
            {MOBILE_PERIOD_OPTIONS.map((opt) => {
              const effectiveActive =
                period === 'all' ? opt.id === getCurrentTimePeriod() : period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.periodOptionRow} ${
                    effectiveActive ? styles.periodOptionRowActive : ''
                  }`}
                  onClick={() =>
                    void loadFeed(goal, opt.id, {
                      veilLabel: `Switching to ${opt.label}...`,
                    })
                  }
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                    <SmallPeriodIcon id={opt.id} active={effectiveActive} />
                    <span>{opt.label}</span>
                  </span>
                  {effectiveActive && <Check size={14} />}
                </button>
              );
            })}
          </div>
        )}

        {/* 1-for-1 Mobile Goal Switcher & Weekly Plan Progress Popover */}
        {popoverOpen && (
          <div className={styles.popover}>
            <div className={styles.popoverChips}>
              {goals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`${styles.popoverChip} ${goal === g.id ? styles.popoverChipActive : ''}`}
                  onClick={() =>
                    void loadFeed(g.id, period, {
                      veilLabel: `Tuning to ${g.label}...`,
                    })
                  }
                >
                  {g.shortLabel || g.label}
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
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {p.dishName}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'rgba(217, 229, 195, 0.8)' }}>
                        +{p.goalDelta}% · {p.verdictTag}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.relogBtn}
                      onClick={() => recordPlateAndCelebrate(p.dishName, p.verdictTag, p.goalDelta)}
                    >
                      Had again
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${p.dishName}`}
                      onClick={() =>
                        setPlateHistory((prev) => prev.filter((item) => item.id !== p.id))
                      }
                      style={{
                        border: 'none',
                        background: 'none',
                        color: 'rgba(248,245,239,0.65)',
                        padding: 4,
                        cursor: 'pointer',
                        display: 'inline-flex',
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isSpeed2x && <div className={styles.speedBadge}>2x speed</div>}

        {pullDistance > 6 && !feedLoading && (
          <div className={styles.feedLoaderOverlay}>
            <MamaMascot size={22} pose={pullDistance >= 52 ? 'happy' : 'idle'} />
            <span>
              {pullDistance >= 52 ? 'Release for fresh plates...' : 'Pull down to refresh...'}
            </span>
          </div>
        )}

        <div
          className={styles.scroller}
          ref={scrollerRef}
          onScroll={handleScroll}
          style={
            pullDistance > 0
              ? {
                  transform: `translateY(${Math.round(pullDistance * 0.45)}px)`,
                  transition: 'none',
                }
              : { transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' }
          }
          onTouchStart={(e) => {
            if (feedLoading || safeIndex !== 0) return;
            if ((scrollerRef.current?.scrollTop ?? 0) > 4) return;
            const t = e.touches[0];
            if (!t) return;
            pullStartRef.current = { x: t.clientX, y: t.clientY, active: true };
          }}
          onTouchMove={(e) => {
            if (!pullStartRef.current.active) return;
            const t = e.touches[0];
            if (!t) return;
            const dy = t.clientY - pullStartRef.current.y;
            const dx = t.clientX - pullStartRef.current.x;
            if ((scrollerRef.current?.scrollTop ?? 0) > 4 || dy <= 0) {
              if (pullDistance > 0) setPullDistance(0);
              if (dy < -8) pullStartRef.current.active = false;
              return;
            }
            if (dy > 10 && dy > Math.abs(dx) * 1.2) {
              setPullDistance(Math.min(82, Math.round((dy - 10) * 0.48)));
            }
          }}
          onTouchEnd={() => {
            if (!pullStartRef.current.active) return;
            const shouldRefresh = pullDistance >= 52;
            pullStartRef.current.active = false;
            setPullDistance(0);
            if (shouldRefresh && !feedLoading) {
              void loadFeed(goal, period, {
                extraExclude: rawMeals.slice(0, 8).map((m) => m.title),
                veilLabel: 'Refreshing your feed...',
              });
            }
          }}
          onTouchCancel={() => {
            pullStartRef.current.active = false;
            setPullDistance(0);
          }}
        >
          {meals.map((meal, idx) => {
            const cacheKey = `${meal.id}::${goal}`;
            const liveList = liveVideos[cacheKey] || [];
            const live = liveList[0];
            const videoSrc = live?.streamUrl || meal.video || '';
            const posterSrc = live?.coverUrl || meal.poster;
            const handle = live?.author || meal.author;
            const saveKey = `${meal.id}::${goal}`;
            const isSaved = savedMeals.some((s) => s.key === saveKey);
            const isPaused = pausedIdx === idx;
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
                          onError={() => {
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }));
                            setLiveVideos((prev) => {
                              const list = prev[cacheKey];
                              if (!list || list.length <= 1) {
                                setVideoStatus((s) => ({ ...s, [cacheKey]: 'failed' }));
                                setVideoErrorReason((r) => ({ ...r, [cacheKey]: 'unavailable' }));
                                const copy = { ...prev };
                                delete copy[cacheKey];
                                return copy;
                              }
                              return { ...prev, [cacheKey]: list.slice(1) };
                            });
                          }}
                          onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            if (!v.duration || !Number.isFinite(v.duration)) return;
                            const pct = Math.min(100, (v.currentTime / v.duration) * 100);
                            setProgressMap((prev) => ({ ...prev, [idx]: pct }));
                          }}
                        />
                      )}
                      <div className={styles.videoGrad} />

                      {/* Clear loading indicator while resolving /api/video OR buffering stream */}
                      {(() => {
                        const vState = videoStatus[cacheKey];
                        const isFetchingVideo = !videoSrc && vState !== 'failed';
                        const isBufferingStream = Boolean(videoSrc && bufferingIdx[idx]);
                        const showLoading = idx === safeIndex && !isPaused && (isFetchingVideo || isBufferingStream);
                        const failReason = videoErrorReason[cacheKey];
                        const showRetry = idx === safeIndex && !videoSrc && vState === 'failed';

                        if (showLoading) {
                          return (
                            <>
                              <div className={styles.bufferLine} />
                              <div className={styles.videoCenterStatus}>
                                <div className={styles.videoLoadingPill}>
                                  <span className={styles.videoSpinner} />
                                  <span>
                                    {isFetchingVideo ? 'Finding cooking video...' : 'Loading video...'}
                                  </span>
                                </div>
                              </div>
                            </>
                          );
                        }

                        if (showRetry) {
                          return (
                            <div className={styles.videoCenterStatus}>
                              <button
                                type="button"
                                className={styles.videoRetryBtn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestLiveVideo(meal, true);
                                }}
                              >
                                <RefreshCw size={14} />
                                <span>
                                  {failReason === 'quota_exceeded'
                                    ? 'Video limit reached · Retry'
                                    : 'Video unavailable · Tap to retry'}
                                </span>
                              </button>
                            </div>
                          );
                        }

                        return null;
                      })()}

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
                              {meal.time} min · {costStr}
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

                        {handle && (
                          <div className={styles.creatorRow}>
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
                          </div>
                        )}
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
                      onClick={() => openPickDice()}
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

      {/* ===== DOCKED TRANSLUCENT RIGHT DRAWER: RECIPE (COOK OR ORDER SMART) ===== */}
      {activeSheet === 'recipe' && sheetMeal && (() => {
        const smartOrder = getWebSmartOrderGuide(sheetMeal, goal, goalLabel);
        const tmrKey = dateKeyForOffset(1);
        const isPlannedTmr = plannedMeals.some(
          (p) => p.dateKey === tmrKey && p.title.toLowerCase() === sheetMeal.title.toLowerCase()
        );
        return (
          <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
            <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
              <div className={styles.sheetHead}>
                <div>
                  <h2 className={styles.sheetTitle}>{sheetMeal.title}</h2>
                  <p className={styles.sheetSub}>
                    {recipeViewMode === 'outside'
                      ? 'Order out notes'
                      : `${sheetMeal.time} min · ${formatLocalMealCost(
                          sheetMeal.estCostUsd,
                          prefs.country
                        )}`}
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

              {/* Quiet underline mode switch */}
              <div
                style={{
                  display: 'flex',
                  gap: 18,
                  borderBottom: '1px solid rgba(255,252,247,0.12)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setRecipeViewMode('home')}
                  style={{
                    padding: '6px 0 8px',
                    background: 'none',
                    border: 'none',
                    borderBottom:
                      recipeViewMode === 'home'
                        ? '2px solid #F8F5EF'
                        : '2px solid transparent',
                    fontSize: 13,
                    fontWeight: recipeViewMode === 'home' ? 700 : 500,
                    cursor: 'pointer',
                    color:
                      recipeViewMode === 'home'
                        ? '#F8F5EF'
                        : 'rgba(255,252,247,0.58)',
                  }}
                >
                  Cook
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeViewMode('outside')}
                  style={{
                    padding: '6px 0 8px',
                    background: 'none',
                    border: 'none',
                    borderBottom:
                      recipeViewMode === 'outside'
                        ? '2px solid #F8F5EF'
                        : '2px solid transparent',
                    fontSize: 13,
                    fontWeight: recipeViewMode === 'outside' ? 700 : 500,
                    cursor: 'pointer',
                    color:
                      recipeViewMode === 'outside'
                        ? '#F8F5EF'
                        : 'rgba(255,252,247,0.58)',
                  }}
                >
                  Order out
                </button>
              </div>

              {sheetMeal.mamaTip && recipeViewMode === 'home' && (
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
                  <span
                    className={styles.sheetSub}
                    style={{
                      fontWeight: 600,
                      letterSpacing: '0.2px',
                    }}
                  >
                    {recipeViewMode === 'outside' ? 'When ordering' : 'Ingredients'}
                  </span>
                  <div className={styles.portionPills} style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`${styles.portionBtn} ${isPlannedTmr ? styles.portionBtnActive : ''}`}
                      onClick={() => planMealOnWeb(sheetMeal, tmrKey, recipeViewMode)}
                    >
                      {isPlannedTmr ? 'Tomorrow ✓' : '+ Tomorrow'}
                    </button>
                    {recipeViewMode === 'home' &&
                      ([1, 2] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`${styles.portionBtn} ${
                            portions === n ? styles.portionBtnActive : ''
                          }`}
                          onClick={() => setPortions(n)}
                        >
                          {n}x
                        </button>
                      ))}
                  </div>
                </div>

                {recipeViewMode === 'outside' ? (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <strong style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 8 }}>
                      {smartOrder.headline}
                    </strong>
                    <div
                      style={{
                        padding: '12px 0',
                        borderTop: '1px solid rgba(255,252,247,0.1)',
                        fontSize: 13.5,
                        lineHeight: 1.5,
                        color: 'rgba(255,252,247,0.88)',
                      }}
                    >
                      {smartOrder.ask}
                    </div>
                    <div
                      style={{
                        padding: '12px 0',
                        borderTop: '1px solid rgba(255,252,247,0.1)',
                        fontSize: 13.5,
                        lineHeight: 1.5,
                        color: 'rgba(255,252,247,0.82)',
                      }}
                    >
                      {smartOrder.pair}
                    </div>
                  </div>
                ) : (
                  <>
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
                                prev.includes(name)
                                  ? prev.filter((x) => x !== name)
                                  : [...prev, name]
                              )
                            }
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <span
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 9,
                                  border: checked
                                    ? 'none'
                                    : '1.5px solid rgba(255,252,247,0.34)',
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
                                    {isActiveStepTimer
                                      ? `Restart ${mins}m`
                                      : `Start ${mins}m timer`}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              {stepTimer && recipeViewMode === 'home' && (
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
                        setStepTimer((prev) =>
                          prev ? { ...prev, running: !prev.running } : null
                        )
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
                {recipeViewMode === 'outside' ? (
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => {
                      setActiveSheet(null);
                      openScanModal();
                    }}
                  >
                    Snap Plate
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => openMama(sheetMeal, 'Swap an ingredient')}
                  >
                    Swap item
                  </button>
                )}
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() =>
                    recordPlateAndCelebrate(
                      sheetMeal.title,
                      goalLabel,
                      34,
                      sheetMeal.id,
                      sheetMeal.estCostUsd,
                      recipeViewMode
                    )
                  }
                >
                  {recipeViewMode === 'outside' ? 'Log Smart Order' : 'Ate This'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===== DOCKED RIGHT DRAWER: CALENDAR ===== */}
      {activeSheet === 'calendar' && (() => {
        const selectedPlans = plannedMeals.filter((p) => p.dateKey === selectedCalDate);
        const selectedPlates = plateHistory
          .filter((p) => p.dateKey === selectedCalDate)
          .slice()
          .reverse();
        const isTodayOrFuture = selectedCalDate >= todayKey();
        return (
          <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
            <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
              <div className={styles.sheetHead}>
                <div>
                  <h2 className={styles.sheetTitle}>{goalLabel}</h2>
                  <p className={styles.sheetSub}>{calMonthName}</p>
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

              {/* Clean hairline 3-stat row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  padding: '12px 0',
                  borderTop: '1px solid rgba(255,252,247,0.1)',
                  borderBottom: '1px solid rgba(255,252,247,0.1)',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <strong style={{ display: 'block', fontSize: 18 }}>{streak}d</strong>
                  <span className={styles.sheetSub}>
                    {weeklyScorecard.shieldUsedDate ? 'Shielded' : 'Streak'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const msg = `${goalLabel}: ${weeklyScorecard.score}/100 this week · ${streak}d streak on Mama Dish.`;
                    if (canNativeShare) {
                      navigator.share({ text: msg, url: window.location.origin }).catch(() => {});
                    } else {
                      navigator.clipboard
                        ?.writeText(`${msg} ${window.location.origin}`)
                        .then(() => showToast('Score copied'))
                        .catch(() => {});
                    }
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    borderLeft: '1px solid rgba(255,252,247,0.1)',
                    borderRight: '1px solid rgba(255,252,247,0.1)',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                    textAlign: 'center',
                  }}
                >
                  <strong style={{ display: 'block', fontSize: 18 }}>
                    {weeklyScorecard.score}
                  </strong>
                  <span className={styles.sheetSub}>Week score</span>
                </button>
                <div style={{ textAlign: 'center' }}>
                  <strong style={{ display: 'block', fontSize: 18 }}>{onPlanCount}</strong>
                  <span className={styles.sheetSub}>Days on goal</span>
                </div>
              </div>

              {/* Month switcher */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className={styles.sheetClose}
                  aria-label="Previous month"
                  onClick={() => {
                    if (!prefs.isPro && calMonthOffset <= 0) {
                      setPaywallReason(
                        'Unlock your full 90-day calendar history with Mama Dish Pro.'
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
                <strong style={{ fontSize: 14 }}>{calMonthName}</strong>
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
                  const hasPlan = plannedMeals.some((p) => p.dateKey === dk);
                  return (
                    <button
                      key={dk}
                      type="button"
                      className={`${styles.calDay} ${
                        pct >= 60 ? styles.calDayOn : pct > 0 ? styles.calDayPart : ''
                      } ${selectedCalDate === dk ? styles.calDaySel : ''}`}
                      style={
                        hasPlan && pct === 0
                          ? { border: '1px dashed rgba(217,229,195,0.65)' }
                          : undefined
                      }
                      onClick={() => setSelectedCalDate(dk)}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Selected day section header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 10,
                  borderTop: '1px solid rgba(255,252,247,0.1)',
                }}
              >
                <strong style={{ fontSize: 14 }}>
                  {selectedCalDate === todayKey()
                    ? 'Today'
                    : readableWebDate(selectedCalDate)}
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    setSavedSubTab('market');
                    setActiveSheet('saved');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#D9E5C3',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Market list
                </button>
              </div>

              <div className={styles.sheetScroll}>
                {selectedPlans.map((plan) => (
                  <div
                    key={plan.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 0',
                      borderBottom: '1px solid rgba(255,252,247,0.08)',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong style={{ display: 'block', fontSize: 14 }}>
                        {plan.title}
                      </strong>
                      <div className={styles.sheetSub}>
                        Planned · {plan.mode === 'outside' ? 'Order out' : `${plan.timeMinutes} min`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlannedMeals((prev) =>
                          prev.map((x) =>
                            x.id === plan.id
                              ? { ...x, mode: x.mode === 'outside' ? 'home' : 'outside' }
                              : x
                          )
                        )
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'rgba(255,252,247,0.68)',
                        fontSize: 12,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      {plan.mode === 'outside' ? 'Cook' : 'Order out'}
                    </button>
                    <button
                      type="button"
                      title="Mark eaten"
                      onClick={() => {
                        setPlannedMeals((prev) => prev.filter((x) => x.id !== plan.id));
                        recordPlateAndCelebrate(
                          plan.title,
                          goalLabel,
                          34,
                          plan.mealId,
                          undefined,
                          plan.mode
                        );
                      }}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        border: 'none',
                        background: '#58673A',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Check size={13} />
                    </button>
                  </div>
                ))}

                {selectedPlates.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 0',
                      borderBottom: '1px solid rgba(255,252,247,0.08)',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong style={{ display: 'block', fontSize: 14 }}>{p.dishName}</strong>
                      <div className={styles.sheetSub}>
                        +{p.goalDelta}% · {p.source === 'outside' ? 'Ordered out' : 'Cooked'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        recordPlateAndCelebrate(
                          p.dishName,
                          p.verdictTag,
                          p.goalDelta,
                          undefined,
                          undefined,
                          p.source || 'home'
                        )
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#D9E5C3',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Again
                    </button>
                    <button
                      type="button"
                      aria-label="Remove log"
                      onClick={() =>
                        setPlateHistory((prev) => prev.filter((x) => x.id !== p.id))
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'rgba(255,252,247,0.55)',
                        cursor: 'pointer',
                        padding: 2,
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}

                {selectedPlans.length === 0 && selectedPlates.length === 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 0',
                    }}
                  >
                    <span className={styles.sheetSub}>Nothing logged yet.</span>
                    {activeMeal && isTodayOrFuture && (
                      <button
                        type="button"
                        onClick={() => planMealOnWeb(activeMeal, selectedCalDate, 'home')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#D9E5C3',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        Plan {selectedCalDate === dateKeyForOffset(1) ? 'tomorrow' : 'today'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===== DOCKED RIGHT DRAWER: SAVED & SMART MARKET LIST ===== */}
      {activeSheet === 'saved' && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>
                  {savedSubTab === 'market' ? 'Market list' : 'Saved'}
                </h2>
                <p className={styles.sheetSub}>
                  {savedSubTab === 'market'
                    ? `From ${savedMeals.length + upcomingPlans.filter((p) => p.mode === 'home').length} dishes`
                    : `${savedMeals.length} saved${user ? ' · synced' : ''}`}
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

            {/* Saved Plates vs Market List underline tabs */}
            <div
              style={{
                display: 'flex',
                gap: 18,
                borderBottom: '1px solid rgba(255,252,247,0.12)',
              }}
            >
              <button
                type="button"
                onClick={() => setSavedSubTab('plates')}
                style={{
                  padding: '6px 0 8px',
                  background: 'none',
                  border: 'none',
                  borderBottom:
                    savedSubTab === 'plates'
                      ? '2px solid #F8F5EF'
                      : '2px solid transparent',
                  fontSize: 13,
                  fontWeight: savedSubTab === 'plates' ? 700 : 500,
                  cursor: 'pointer',
                  color:
                    savedSubTab === 'plates'
                      ? '#F8F5EF'
                      : 'rgba(255,252,247,0.58)',
                }}
              >
                Saved ({savedMeals.length})
              </button>
              <button
                type="button"
                onClick={() => setSavedSubTab('market')}
                style={{
                  padding: '6px 0 8px',
                  background: 'none',
                  border: 'none',
                  borderBottom:
                    savedSubTab === 'market'
                      ? '2px solid #F8F5EF'
                      : '2px solid transparent',
                  fontSize: 13,
                  fontWeight: savedSubTab === 'market' ? 700 : 500,
                  cursor: 'pointer',
                  color:
                    savedSubTab === 'market'
                      ? '#F8F5EF'
                      : 'rgba(255,252,247,0.58)',
                }}
              >
                Market list ({marketListItems.filter((i) => !i.isAtHomeStaple).length})
              </button>
            </div>

            {savedSubTab === 'plates' ? (
              <>
                {savedMeals.length >= 3 && (
                  <input
                    type="text"
                    className={styles.chatInput}
                    placeholder="Search saved dishes..."
                    value={savedSearch}
                    onChange={(e) => setSavedSearch(e.target.value)}
                    style={{ width: '100%', flex: 'none' }}
                  />
                )}

                <div className={styles.sheetScroll}>
                  {savedMeals.length === 0 ? (
                    <div className={styles.cardBox}>
                      Double-tap any video or tap the heart on the right rail to save your favorite dishes here — Mama auto-builds your Market List from them!
                    </div>
                  ) : (
                    savedMeals
                      .slice()
                      .reverse()
                      .filter(
                        (entry) =>
                          !savedSearch.trim() ||
                          entry.meal.title
                            .toLowerCase()
                            .includes(savedSearch.trim().toLowerCase()) ||
                          entry.goalLabel
                            .toLowerCase()
                            .includes(savedSearch.trim().toLowerCase())
                      )
                      .map((entry, sIdx) => {
                        const liveThumb = liveVideos[entry.key]?.[0]?.coverUrl;
                        const thumbSrc = liveThumb || entry.meal.poster;
                        return (
                          <div
                            key={entry.key}
                            className={styles.cardBox}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              padding: 10,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => openRecipeFor(entry.meal)}
                              style={{
                                flex: 1,
                                minWidth: 0,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 11,
                                background: 'none',
                                border: 'none',
                                color: 'inherit',
                                textAlign: 'left',
                                padding: 0,
                                cursor: 'pointer',
                              }}
                            >
                              <img
                                src={thumbSrc}
                                alt={entry.meal.title}
                                onError={(e) => {
                                  const fb =
                                    VERIFIED_FOOD_PLACEHOLDERS[
                                      sIdx % VERIFIED_FOOD_PLACEHOLDERS.length
                                    ];
                                  if (e.currentTarget.src !== fb) {
                                    e.currentTarget.src = fb;
                                  }
                                }}
                                style={{
                                  width: 50,
                                  height: 62,
                                  borderRadius: 11,
                                  objectFit: 'cover',
                                  flexShrink: 0,
                                  background: '#1D2218',
                                }}
                              />
                              <span style={{ minWidth: 0, flex: 1 }}>
                                <strong
                                  style={{
                                    display: 'block',
                                    fontSize: 14.5,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {entry.meal.title}
                                </strong>
                                <span className={styles.sheetSub} style={{ display: 'block' }}>
                                  {entry.goalLabel} · {entry.meal.time}m ·{' '}
                                  {formatLocalMealCost(entry.meal.estCostUsd, prefs.country)}
                                </span>
                              </span>
                            </button>

                            <button
                              type="button"
                              aria-label={`Remove ${entry.meal.title} from Saved`}
                              title="Unsave"
                              onClick={() => {
                                setSavedMeals((prev) =>
                                  prev.filter((s) => s.key !== entry.key)
                                );
                                showToast('Removed from Saved');
                                if (user) {
                                  fetch(
                                    `/api/sync/saved-meals?id=${encodeURIComponent(entry.meal.id)}`,
                                    { method: 'DELETE' }
                                  ).catch(() => {});
                                }
                              }}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                border: '1px solid rgba(248, 113, 113, 0.28)',
                                background: 'rgba(248, 113, 113, 0.12)',
                                color: '#F87171',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <Heart size={14} fill="#F87171" />
                            </button>
                          </div>
                        );
                      })
                  )}
                </div>
              </>
            ) : (
              <>
                <div className={styles.sheetScroll}>
                  {marketListItems.length === 0 ? (
                    <div className={styles.cardBox}>
                      Save 2–3 dishes from the video feed or plan tomorrow&apos;s meal, and Mama merges every ingredient here automatically.
                    </div>
                  ) : (
                    <>
                      {marketListItems.some((i) => !i.isAtHomeStaple) && (
                        <div className={styles.cardBox}>
                          <div
                            className={styles.sheetSub}
                            style={{
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              marginBottom: 6,
                              letterSpacing: '0.4px',
                            }}
                          >
                            To pick up
                          </div>
                          {marketListItems
                            .filter((i) => !i.isAtHomeStaple)
                            .map((item) => {
                              const checked = checkedMarketKeys.includes(item.key);
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  className={`${styles.ingCheckBtn} ${checked ? styles.ingDone : ''}`}
                                  onClick={() =>
                                    setCheckedMarketKeys((prev) =>
                                      prev.includes(item.key)
                                        ? prev.filter((k) => k !== item.key)
                                        : [...prev, item.key]
                                    )
                                  }
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                    <span
                                      style={{
                                        width: 18,
                                        height: 18,
                                        borderRadius: 9,
                                        border: checked
                                          ? 'none'
                                          : '1.5px solid rgba(255,252,247,0.34)',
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
                                    <span style={{ textAlign: 'left' }}>
                                      <strong style={{ display: 'block' }}>{item.name}</strong>
                                      {item.mealCount > 1 && (
                                        <span style={{ fontSize: 11, opacity: 0.65 }}>
                                          Used in {item.mealCount} meals
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <span>{item.combinedAmount}</span>
                                </button>
                              );
                            })}
                        </div>
                      )}

                      {marketListItems.some((i) => i.isAtHomeStaple) && (
                        <div className={styles.cardBox}>
                          <div
                            className={styles.sheetSub}
                            style={{
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              marginBottom: 6,
                              letterSpacing: '0.4px',
                            }}
                          >
                            Likely already at home
                          </div>
                          {marketListItems
                            .filter((i) => i.isAtHomeStaple)
                            .map((item) => (
                              <div
                                key={item.key}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '7px 0',
                                  fontSize: 13,
                                  opacity: 0.82,
                                }}
                              >
                                <span>{item.name}</span>
                                <span
                                  style={{
                                    fontSize: 11,
                                    color: '#D9E5C3',
                                    background: 'rgba(88,103,58,0.28)',
                                    padding: '2px 8px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                  }}
                                >
                                  At home
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {marketListItems.length > 0 && (
                  <div className={styles.sheetFooter}>
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      style={{ flex: 1 }}
                      onClick={() => {
                        const txt = formatWebMarketListShareText(
                          marketListItems,
                          checkedMarketKeys,
                          savedMeals.length +
                            upcomingPlans.filter((p) => p.mode === 'home').length
                        );
                        if (canNativeShare) {
                          navigator.share({ text: txt }).catch(() => {});
                        } else {
                          navigator.clipboard
                            ?.writeText(txt)
                            .then(() => showToast('Market list copied'))
                            .catch(() => {});
                        }
                      }}
                    >
                      Share list
                    </button>
                  </div>
                )}
              </>
            )}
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
          onOpenGetApp={() => setGetAppOpen(true)}
          onNotifyToast={showToast}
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
              <img
                src={shareMeal.poster}
                alt={shareMeal.title}
                className={styles.shareThumb}
                onError={(e) => {
                  const fb = VERIFIED_FOOD_PLACEHOLDERS[0];
                  if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                }}
              />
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
                <span className={styles.socialCircle} style={{ background: '#25D366' }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.9 11.9 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42Zm-8.46 18.3h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.24c0-5.45 4.44-9.88 9.91-9.88 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.88-9.9 9.88Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
                  </svg>
                </span>
                <span>WhatsApp</span>
              </a>
              <a
                className={styles.socialBtn}
                href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span
                  className={styles.socialCircle}
                  style={{
                    background: '#14171A',
                    border: '1px solid rgba(255,255,255,0.18)',
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </span>
                <span>X</span>
              </a>
              <a
                className={styles.socialBtn}
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.socialCircle} style={{ background: '#24A1DE' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                    <path d="M21.94 3.66a1.5 1.5 0 0 0-1.64-.26L2.46 10.64c-1.16.47-1.14 2.13.03 2.57l4.53 1.7 1.75 5.39c.34 1.05 1.7 1.32 2.42.49l2.58-2.96 4.78 3.53c.88.65 2.13.16 2.35-.92l2.52-15.27a1.5 1.5 0 0 0-.48-1.51ZM9.4 14.37l8.58-7.43-6.87 8.75-.27 3.01-1.44-4.33Z" />
                  </svg>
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
          prefs={prefs}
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
                  spentThisWeek: prefs.spentThisWeek ?? 0,
                  cookingGear: prefs.cookingGear,
                  timeLimitMinutes: prefs.timeLimitMinutes,
                  cuisineAnchor: prefs.cuisineAnchor,
                  dietaryRestrictions: prefs.dietaryRestrictions,
                }),
              }).catch(() => {});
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
          onCompleteTuning={({
            goal: nextGoal,
            countryId,
            favoriteStaples,
            dietaryRestrictions,
          }) => {
            const nextCountry = getCountryById(countryId);
            const nextPrefs: KitchenPassPrefs = {
              ...prefs,
              country: nextCountry.id,
              currencyCode: nextCountry.currencyCode,
              currencySymbol: nextCountry.currencySymbol,
              weeklyBudget:
                countryId !== prefs.country ? nextCountry.defaultWeeklyBudget : prefs.weeklyBudget,
              favoriteStaples,
              dietaryRestrictions,
            };
            updatePrefs(nextPrefs);
            void loadFeed(nextGoal, period, {
              prefsOverride: nextPrefs,
              extraExclude: rawMeals.slice(0, 6).map((m) => m.title),
              veilLabel: 'Tuning your feed...',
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
            fetch('/api/sync/state', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ incrementScans: true }),
            }).catch(() => {});
          }}
          onLogScannedPlate={(res: VisionScanResult) => {
            setScanOpen(false);
            recordPlateAndCelebrate(res.dishName, res.impactTag, res.goalDelta);
          }}
          onApplyIngredients={(items: string[], scannedRecords?: PantryItemRecord[]) => {
            setScanOpen(false);
            if (!items.length) return;
            const incomingRecords: PantryItemRecord[] =
              scannedRecords && scannedRecords.length > 0
                ? scannedRecords
                : items.map((name) => ({ name, quantity: null, category: 'pantryStaples' }));
            setPantryItems((prev) => {
              const byName = new Map<string, PantryItemRecord>();
              for (const item of incomingRecords) {
                byName.set(item.name.toLowerCase(), item);
              }
              for (const existing of prev) {
                const k = existing.name.toLowerCase();
                if (!byName.has(k)) byName.set(k, existing);
              }
              const merged = Array.from(byName.values()).slice(0, 60);
              fetch('/api/sync/pantry', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: merged }),
              }).catch(() => {});
              return merged;
            });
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

      {cameraHomeOpen && (
        <CameraHomeScreen
          goal={goal}
          countryId={prefs.country}
          weeklyBudget={prefs.weeklyBudget}
          pantryItems={pantryItems}
          scansUsed={effectiveScansUsed}
          freeScanLimit={FREE_DAILY_SCANS}
          isPro={prefs.isPro}
          onScanCountChange={(nextCount) => {
            setServerScansUsed(nextCount);
            const curKey = todayKey();
            setDailyUsage((prev) => {
              const base =
                prev.dateKey === curKey ? prev : { dateKey: curKey, chats: 0, scans: 0 };
              return { ...base, scans: Math.max(base.scans, nextCount) };
            });
          }}
          onPantrySaved={(savedList) => {
            setPantryItems(savedList);
            showToast(`Saved ${savedList.length} item${savedList.length === 1 ? '' : 's'} to pantry`);
          }}
          onJustDecide={(maxMealBudgetLocal) => {
            if (typeof maxMealBudgetLocal !== 'number') {
              rollBudgetCapRef.current = undefined;
            }
            openPickDice(maxMealBudgetLocal);
          }}
          onSaveBudget={async (nextWeeklyBudget) => {
            const c = getCountryById(prefs.country);
            try {
              const res = await fetch('/api/sync/preferences', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  country: c.id,
                  countryName: c.name,
                  currencyCode: c.currencyCode,
                  currencySymbol: c.currencySymbol,
                  weeklyBudget: nextWeeklyBudget,
                  spentThisWeek: prefs.spentThisWeek ?? 0,
                  cookingGear: prefs.cookingGear,
                  timeLimitMinutes: prefs.timeLimitMinutes,
                  cuisineAnchor: prefs.cuisineAnchor,
                  dietaryRestrictions: prefs.dietaryRestrictions,
                  bodyGoal: goal,
                }),
              });
              if (!res.ok) return false;
              setPrefs((prev) => ({ ...prev, weeklyBudget: nextWeeklyBudget }));
              return true;
            } catch {
              return false;
            }
          }}
          onRequestSignup={() => setAuthModalStep('signup')}
        />
      )}

      {pickCandidate && (
        <RollRevealModal
          meal={pickCandidate}
          countryId={prefs.country}
          goalLabel={goalLabel}
          pantryNames={pantryItems.map((p) => p.name)}
          onClose={() => {
            rollBudgetCapRef.current = undefined;
            setPickCandidate(null);
          }}
          onRollAgain={() => openPickDice()}
          onCookThis={(winner) => {
            setPickCandidate(null);
            if (!cameraHomeOpen) {
              const idx = meals.findIndex((m) => m.id === winner.id);
              if (idx >= 0) {
                setActiveIndex(idx);
                const target = scrollerRef.current?.children[idx] as HTMLElement | undefined;
                if (target) target.scrollIntoView({ behavior: 'smooth' });
              }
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
          user={user}
          reasonLabel={paywallReason || undefined}
          onClose={() => setPaywallReason(null)}
          onRequireAuth={() => setAuthModalStep('signup')}
          onOpenGetApp={() => setGetAppOpen(true)}
        />
      )}

      {getAppOpen && (
        <GetAppModal
          onClose={() => setGetAppOpen(false)}
          onNotifyToast={showToast}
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

      {feedLoading && (
        <div className={styles.switchVeilOverlay}>
          <MamaMascot size={66} pose="thinking" />
          <span>{switchingLabel || 'Tuning your feed...'}</span>
        </div>
      )}

      {!feedLoading && loadingMore && (
        <div className={styles.feedLoaderOverlay}>
          <MamaMascot size={24} pose="thinking" />
          <span>Finding another plate...</span>
        </div>
      )}

      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
