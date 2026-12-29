'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { trackFunnelEvent, trackPageVisitOnce } from '@/lib/analytics';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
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
  ShoppingBag,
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
  formatCurrencyAmount,
  formatLocalMealCost,
  getCountryById,
  isMealCompliantWithPrefs,
} from '@/lib/countries';
import { priceMealIngredients } from '@/lib/marketPrices';
import {
  deductMealFromPantry,
  type PantryDeductionChange,
} from '@/lib/pantryDeduction';
import {
  buildThreeDayPantryPlan,
  type ThreeDayPlanSlot,
} from '@/lib/pantryPlanner';
import {
  isRealVideoCoverUrl,
  MAMA_PLACEHOLDER_ASSET,
} from '@/lib/placeholders';
import {
  buildWebSmartMarketList,
  formatWebMarketListShareText,
} from '@/lib/smartMarketList';
import { checkAndFireScheduledWebNudge } from '@/lib/webNotifications';
import {
  isProOnlyGoal,
  type CalendarEntryRecord,
  type GoalId,
  type GoalOption,
  type KitchenFeedMode,
  type KitchenPassPrefs,
  type MamaClientAction,
  type MealItem,
  type MealPeriod,
  type PantryItemRecord,
  type PlannedMeal,
  type PlateLog,
  type SessionUser,
  type UserItemPriceRecord,
  type VisionScanResult,
} from '@/lib/types';
import { AuthOnboardingModal, type AuthOverlayStep } from './AuthOnboardingModal';
import { BudgetShoppingDock } from './BudgetShoppingDock';
import { CameraHomeScreen } from './CameraHomeScreen';
import { CelebrationModal } from './CelebrationModal';
import { FeedTourOverlay, type WebTourStepId } from './FeedTourOverlay';
import { GetAppModal } from './GetAppModal';
import { MamaMascot } from './MamaMascot';
import { MamaPaywallModal } from './MamaPaywallModal';
import { MamaPlatePlaceholder } from './MamaPlatePlaceholder';
import { PantryQuantitySheet } from './PantryQuantitySheet';
import { ProfileDrawerContent } from './ProfileDrawerContent';
import { RollRevealModal } from './RollRevealModal';
import {
  ThreeDayPlanCards,
  type PlanCardMediaInfo,
} from './ThreeDayPlanCards';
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
  initialOpenScan?: boolean;
}

interface StoredState {
  goal: GoalId;
  muted: boolean;
  prefs: KitchenPassPrefs;
  countryCustomized?: boolean;
  feedMode?: KitchenFeedMode;
  activeBudgetLocal?: number | null;
  pickedBudgetMeals?: MealItem[];
  seenTitles: string[];
  seenVideoIds?: string[];
  hasCompletedTour: boolean;
  pantryItems?: PantryItemRecord[];
  userItemPrices?: UserItemPriceRecord[];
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

interface AteConfirmationState {
  calendarId: string;
  memoryId: string;
  decisionId: string;
  mealId: string;
  dishTitle: string;
  dateKey: string;
  source: 'home' | 'outside';
  previousSpentThisWeek: number;
  previousPantry: PantryItemRecord[];
  nextPantry: PantryItemRecord[];
  deductions: PantryDeductionChange[];
  summaryNote: string;
  alreadyLoggedPrompt?: boolean;
}

const STORAGE_KEY = 'mama_next_web_v2';
const LEGACY_KEY = 'mama_next_web_v1';
const FREE_DAILY_CHATS = 5;
const FREE_DAILY_SCANS = 2;
const TOUR_STEPS: WebTourStepId[] = ['swipe', 'goal', 'scan', 'ate', 'recipe'];

function PlateWithCheckIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {/* Outer dinner plate rim */}
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      {/* Subtle inner ceramic plate curve */}
      <path
        d="M6.3 11.4A5.7 5.7 0 0 1 11.4 6.3"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.52"
      />
      {/* Crisp check inside plate */}
      <path
        d="M8.5 12.4L10.8 14.7L15.7 9.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
  initialOpenScan = false,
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
  const loadingMoreRef = useRef(false);
  const lastPrefetchDeckLenRef = useRef<number>(-1);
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

  // Camera-First Home Stage: only open on camera when explicitly requested (?scan=1) or no saved pantry
  const [cameraHomeOpen, setCameraHomeOpen] = useState<boolean>(() => Boolean(initialOpenScan));
  const [hasEnteredFeedOnce, setHasEnteredFeedOnce] = useState<boolean>(() => Boolean(initialDishId));
  const [pantryNudgeDismissed, setPantryNudgeDismissed] = useState<boolean>(false);
  const userOpenedCameraRef = useRef<boolean>(Boolean(initialOpenScan));
  const [feedMode, setFeedMode] = useState<KitchenFeedMode>('pantry');
  const [activeBudgetLocal, setActiveBudgetLocal] = useState<number | null>(null);
  const [pickedBudgetMeals, setPickedBudgetMeals] = useState<MealItem[]>([]);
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
  const [paywallPlan, setPaywallPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [ateConfirm, setAteConfirm] = useState<AteConfirmationState | null>(null);
  const [quantityEditorCtx, setQuantityEditorCtx] = useState<{
    dishTitle: string;
    deductions: PantryDeductionChange[];
  } | null>(null);
  const lastAteByTitleRef = useRef<Record<string, AteConfirmationState>>({});
  const ateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [portions, setPortions] = useState<1 | 2>(1);
  const [checkedIngs, setCheckedIngs] = useState<string[]>([]);
  const [stepTimer, setStepTimer] = useState<{
    stepIdx: number;
    remaining: number;
    running: boolean;
  } | null>(null);

  const [savedMeals, setSavedMeals] = useState<StoredState['savedMeals']>([]);
  const [pantryItems, setPantryItems] = useState<PantryItemRecord[]>([]);
  const [userItemPrices, setUserItemPrices] = useState<UserItemPriceRecord[]>([]);
  const [plannedMeals, setPlannedMeals] = useState<PlannedMeal[]>([]);
  const [checkedMarketKeys, setCheckedMarketKeys] = useState<string[]>([]);
  const [savedSubTab, setSavedSubTab] = useState<'plates' | 'market'>('plates');
  const [calendarSubTab, setCalendarSubTab] = useState<'plan' | 'month'>('plan');
  const [plannerPool, setPlannerPool] = useState<MealItem[]>([]);
  const [rejectedPlanByDate, setRejectedPlanByDate] = useState<Record<string, string[]>>({});
  const plannerFetchStartedRef = useRef(false);
  const [recipeViewMode, setRecipeViewMode] = useState<'home' | 'outside'>('home');
  const [plateHistory, setPlateHistory] = useState<PlateLog[]>([]);
  const [dailyUsage, setDailyUsage] = useState<{ dateKey: string; chats: number; scans: number }>({
    dateKey: todayKey(),
    chats: 0,
    scans: 0,
  });

  const [liveVideos, setLiveVideos] = useState<Record<string, LiveVideoData[]>>({});
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [videoStatus, setVideoStatus] = useState<
    Record<string, 'loading' | 'ready' | 'failed'>
  >({});
  const [videoErrorReason, setVideoErrorReason] = useState<Record<string, string>>({});
  const [getAppOpen, setGetAppOpen] = useState(false);
  const fetchedVideoKeysRef = useRef<Record<string, boolean>>({});
  const autoRefreshedVideoKeysRef = useRef<Record<string, boolean>>({});
  const cachedPoolKeysRef = useRef<Record<string, boolean>>({});
  const startedPlaybackKeysRef = useRef<Record<string, boolean>>({});
  const sameUrlRetryKeysRef = useRef<Record<string, number>>({});
  const liveVideosRef = useRef<Record<string, LiveVideoData[]>>({});
  useEffect(() => {
    liveVideosRef.current = liveVideos;
  }, [liveVideos]);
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
    null | 'recipe' | 'calendar' | 'mama' | 'share' | 'saved' | 'budget' | 'profile'
  >(null);
  const [sheetMeal, setSheetMeal] = useState<MealItem | null>(null);
  const [selectedCalDate, setSelectedCalDate] = useState(todayKey());
  const [calMonthOffset, setCalMonthOffset] = useState(0);

  const [planCardMedia, setPlanCardMedia] = useState<Record<string, PlanCardMediaInfo>>({});
  const planVideoFetchedRef = useRef<Record<string, boolean>>({});
  const [mamaThread, setMamaThread] = useState<
    { role: 'mama' | 'user'; text: string; showPlanCards?: boolean }[]
  >([]);
  const [mamaQuickReplies, setMamaQuickReplies] = useState<string[]>([
    'Swap an ingredient',
    'Pick one for me',
    'How does this fit my goal?',
  ]);
  const [mamaInput, setMamaInput] = useState('');
  const [mamaBusy, setMamaBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState('');

  // Filter meals by dietary restrictions, hidden dishes, AND live user-saved prices when in Budget Mode
  const pantryNamesForPricing = useMemo(
    () => (feedMode === 'pantry' ? pantryItems.map((p) => p.name) : []),
    [feedMode, pantryItems]
  );

  const meals = useMemo(() => {
    const compliant = rawMeals.filter((m) => isMealCompliantWithPrefs(m, prefs));
    const baseList = compliant.length > 0 ? compliant : rawMeals;
    const repriced = baseList.map((m) => {
      const priced = priceMealIngredients(
        m,
        prefs.country,
        userItemPrices,
        pantryNamesForPricing
      );
      return {
        ...m,
        estCostLocal: priced.totalLocal,
        estCostUsd: priced.estCostUsdEquivalent > 0 ? priced.estCostUsdEquivalent : m.estCostUsd,
        priceConfidence: priced.confidence,
      };
    });

    if (feedMode === 'budget' && activeBudgetLocal && activeBudgetLocal > 0) {
      const pickedIds = new Set(pickedBudgetMeals.map((pm) => pm.id));
      const withinBudget = repriced.filter(
        (m) => pickedIds.has(m.id) || (m.estCostLocal ?? 0) <= activeBudgetLocal * 1.05
      );
      if (withinBudget.length >= 2) {
        return withinBudget;
      }
      return [...repriced].sort((a, b) => (a.estCostLocal ?? 0) - (b.estCostLocal ?? 0));
    }

    return repriced;
  }, [
    rawMeals,
    prefs,
    userItemPrices,
    pantryNamesForPricing,
    feedMode,
    activeBudgetLocal,
    pickedBudgetMeals,
  ]);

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
                isPro: false,
              };
            } else if (hasExplicitCountry) {
              effectivePrefs = { ...effectivePrefs, ...parsed.prefs, isPro: false };
            } else {
              // Keep non-country taste settings (diet, hidden dishes) while auto-matching real geo country; isPro comes strictly from server
              effectivePrefs = {
                ...effectivePrefs,
                cookingGear: parsed.prefs.cookingGear || effectivePrefs.cookingGear,
                timeLimitMinutes:
                  parsed.prefs.timeLimitMinutes || effectivePrefs.timeLimitMinutes,
                dietaryRestrictions:
                  parsed.prefs.dietaryRestrictions || effectivePrefs.dietaryRestrictions,
                neverShowDishes:
                  parsed.prefs.neverShowDishes || effectivePrefs.neverShowDishes,
                isPro: false,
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
          if (Array.isArray(parsed.userItemPrices)) {
            setUserItemPrices(parsed.userItemPrices.slice(0, 200));
          }
          if (parsed.feedMode === 'budget' || parsed.feedMode === 'pantry') {
            setFeedMode(parsed.feedMode);
          }
          if (typeof parsed.activeBudgetLocal === 'number' && parsed.activeBudgetLocal > 0) {
            setActiveBudgetLocal(parsed.activeBudgetLocal);
          }
          if (Array.isArray(parsed.pickedBudgetMeals)) {
            setPickedBudgetMeals(parsed.pickedBudgetMeals.slice(0, 20));
          }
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

      let localPantryList: PantryItemRecord[] = [];
      let localActiveBudget: number | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const lp = JSON.parse(raw) as Partial<StoredState>;
          if (Array.isArray(lp.pantryItems)) localPantryList = lp.pantryItems.filter((p) => p?.name?.trim());
          if (typeof lp.activeBudgetLocal === 'number' && lp.activeBudgetLocal > 0) {
            localActiveBudget = lp.activeBudgetLocal;
          }
        }
      } catch {
        // ignore
      }

      const hasLocalSavedPantry = localPantryList.length > 0;
      const shouldOpenFeedOnLoad =
        !initialOpenScan &&
        (Boolean(initialDishId || initialFocusQuery) || hasLocalSavedPantry || Boolean(localActiveBudget));

      if (initialOpenScan) {
        userOpenedCameraRef.current = true;
        setCameraHomeOpen(true);
        trackFunnelEvent('scan_started');
      } else if (shouldOpenFeedOnLoad) {
        setHasEnteredFeedOnce(true);
        setCameraHomeOpen(false);
      } else if (!userOpenedCameraRef.current) {
        setCameraHomeOpen(true);
      }
      trackPageVisitOnce('/feed');

      setPrefs(effectivePrefs);
      setCountryCustomized(hasExplicitCountry);

      if (!completedTour && !initialDishId && !initialFocusQuery && shouldOpenFeedOnLoad) {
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

      // Handle /pricing upgrade deep-links (`/?upgrade=monthly|yearly`) and post-checkout confirmation (`/?upgraded=1`)
      try {
        const sp = new URLSearchParams(window.location.search);
        const upg = sp.get('upgrade');
        if (upg === 'monthly' || upg === 'yearly') {
          setPaywallPlan(upg);
          setPaywallReason('');
          trackFunnelEvent('paywall_viewed');
        } else if (sp.get('upgraded') === '1') {
          showToast('Payment received — unlocking Mama Pro...');
        }
      } catch {}

      // Default to the visitor's CURRENT location (IP) unless they picked a country themselves
      if (!hasExplicitCountry) {
        fetch('/api/geo')
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { country?: string | null; source?: string } | null) => {
            if (cancelled || !j?.country || j.source !== 'ip') return;
            const c = getCountryById(j.country);
            setPrefs((prev) =>
              prev.country === c.id
                ? prev
                : {
                    ...prev,
                    country: c.id,
                    currencyCode: c.currencyCode,
                    currencySymbol: c.currencySymbol,
                    weeklyBudget: c.defaultWeeklyBudget,
                  }
            );
          })
          .catch(() => {});
      }

      // Hydrate fresh AI meals immediately when opening on the feed (including saved-pantry users)
      if (!initialDishId && !initialFocusQuery && shouldOpenFeedOnLoad) {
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
          ...(localPantryList.length > 0
            ? { pantry: localPantryList.map((p) => p.name).join(',') }
            : {}),
        });
        fetch(`/api/feed?${qs.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((json: { meals?: MealItem[]; liveCount?: number } | null) => {
            if (cancelled || !Array.isArray(json?.meals) || json.meals.length === 0) return;
            const freshMeals = json.meals;
            setRawMeals((prev) => {
              const curCard = prev[activeIndexRef.current];
              const curKey = curCard ? `${curCard.id}::${initialGoal}` : '';
              const curAlreadyHasVideo = Boolean(
                curCard &&
                  (curCard.video ||
                    (curKey && (liveVideosRef.current[curKey]?.length || 0) > 0) ||
                    (curKey && startedPlaybackKeysRef.current[curKey]))
              );
              // Only swap card 0 if user is still on card 0 AND no video has started/loaded for it yet
              if (
                activeIndexRef.current === 0 &&
                !curAlreadyHasVideo &&
                (effectivePrefs.country !== initialCountry || (json.liveCount || 0) > 0)
              ) {
                return freshMeals;
              }
              // Preserve the card the user is watching (and earlier cards); place fresh AI cards right next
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
        feedMode,
        activeBudgetLocal,
        pickedBudgetMeals,
        seenTitles,
        seenVideoIds,
        hasCompletedTour: tourIdx === -1,
        pantryItems,
        userItemPrices,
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
    feedMode,
    activeBudgetLocal,
    pickedBudgetMeals,
    seenTitles,
    seenVideoIds,
    tourIdx,
    pantryItems,
    userItemPrices,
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
              bodyGoal?: string;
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
            itemPrices?: UserItemPriceRecord[];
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

          const serverIsPro = Boolean(u.isPro);
          setPrefs((prev) => ({
            ...prev,
            isPro: serverIsPro,
            ...(!u.isGuest && u.country ? { country: u.country } : {}),
            ...(!u.isGuest && u.currencyCode ? { currencyCode: u.currencyCode } : {}),
            ...(!u.isGuest && u.currencySymbol ? { currencySymbol: u.currencySymbol } : {}),
            ...(typeof u.weeklyBudget === 'number' && u.weeklyBudget > 0 && !u.isGuest
              ? { weeklyBudget: u.weeklyBudget }
              : {}),
            ...(typeof u.spentThisWeek === 'number' && u.spentThisWeek > 0
              ? { spentThisWeek: u.spentThisWeek }
              : {}),
            ...(tp?.cuisineAnchor === 'african_caribbean' ||
            tp?.cuisineAnchor === 'weeknight_comfort' ||
            tp?.cuisineAnchor === 'global'
              ? { cuisineAnchor: tp.cuisineAnchor }
              : {}),
            ...(tp?.dietaryRestrictions?.length
              ? { dietaryRestrictions: tp.dietaryRestrictions }
              : {}),
          }));
          if (!u.isGuest && u.country) {
            setCountryCustomized(true);
          }
          if (serverIsPro && typeof u.bodyGoal === 'string' && goals.some((g) => g.id === u.bodyGoal)) {
            setGoal(u.bodyGoal as GoalId);
          } else if (!serverIsPro) {
            setGoal((cur) => (isProOnlyGoal(cur) ? 'balanced' : cur));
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
            // Saved pantry exists on server (even after cleared localStorage) -> open on feed, don't force camera
            if (!userOpenedCameraRef.current) {
              setHasEnteredFeedOnce(true);
              setCameraHomeOpen(false);
            }
          }

          if (Array.isArray(data?.itemPrices) && data.itemPrices.length > 0) {
            setUserItemPrices((prev) => {
              const byKey = new Map<string, UserItemPriceRecord>();
              for (const p of data.itemPrices!) {
                const k = `${p.itemKey.toLowerCase()}::${p.unit.toLowerCase()}::${p.country.toUpperCase()}::${p.currencyCode.toUpperCase()}`;
                byKey.set(k, p);
              }
              for (const localP of prev) {
                const k = `${localP.itemKey.toLowerCase()}::${localP.unit.toLowerCase()}::${localP.country.toUpperCase()}::${localP.currencyCode.toUpperCase()}`;
                if (!byKey.has(k)) byKey.set(k, localP);
              }
              return Array.from(byKey.values()).slice(0, 200);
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
                    poster: isRealVideoCoverUrl(sm.imageUrl) ? sm.imageUrl : '',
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

  // Parallel fetch tuned for RapidAPI Pro (300 req/min): active card + next 2 preload immediately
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

      void (async () => {
        try {
          const r = await fetch('/api/video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dish: meal.title,
              ingredients: meal.ingredients.slice(0, 4).map(([name]) => name),
              goal,
              forceRefresh,
              excludeIds: seenVideoIdsRef.current.slice(-60),
            }),
          });
          const json = (r.ok ? await r.json() : null) as {
            success?: boolean;
            video?: LiveVideoData;
            alternates?: LiveVideoData[];
            cached?: boolean;
            reason?: string;
          } | null;

          if (json?.success && json.video?.streamUrl) {
            if (json.cached) {
              cachedPoolKeysRef.current[cacheKey] = true;
            }
            setLiveVideos((prev) => {
              // Never overwrite a video that's already loaded unless explicitly force-refreshed
              if (!forceRefresh && prev[cacheKey]?.length > 0) {
                return prev;
              }
              return {
                ...prev,
                [cacheKey]: [
                  json.video!,
                  ...(Array.isArray(json.alternates) ? json.alternates : []),
                ],
              };
            });
            setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'ready' }));
          } else {
            const reason = json?.reason || 'unavailable';
            setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'failed' }));
            setVideoErrorReason((prev) => ({ ...prev, [cacheKey]: reason }));
            if (reason !== 'quota_exceeded' && reason !== 'cache_only') {
              delete fetchedVideoKeysRef.current[cacheKey];
            }
          }
        } catch {
          setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'failed' }));
          setVideoErrorReason((prev) => ({ ...prev, [cacheKey]: 'unavailable' }));
          delete fetchedVideoKeysRef.current[cacheKey];
        }
      })();
    },
    [goal]
  );

  useEffect(() => {
    if (cameraHomeOpen) return;
    const active = meals[safeIndex];
    if (active) requestLiveVideo(active, false);
    const next1 = meals[safeIndex + 1];
    if (next1) requestLiveVideo(next1, false);
    const next2 = meals[safeIndex + 2];
    if (next2) requestLiveVideo(next2, false);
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

  // Lazy zero-cost load of the broad regional + cross-country planner pool (0 RapidAPI calls)
  useEffect(() => {
    if (!hydrated || plannerFetchStartedRef.current) return;
    if (activeSheet !== 'calendar' && activeSheet !== 'mama') return;
    plannerFetchStartedRef.current = true;
    const qs = new URLSearchParams({
      goal,
      country: prefs.country,
    });
    fetch(`/api/plan?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { candidatePool?: MealItem[] } | null) => {
        if (Array.isArray(json?.candidatePool) && json.candidatePool.length > 0) {
          setPlannerPool(json.candidatePool);
        }
      })
      .catch(() => {
        plannerFetchStartedRef.current = false;
      });
  }, [hydrated, activeSheet, goal, prefs.country]);

  // Reactive 3-day pantry plan: updates instantly whenever pantry, Ate logs, Kept plans, or "Another" changes.
  // Nothing goes on `plannedMeals` / calendar until the user taps Keep.
  const threeDayPlan = useMemo(() => {
    const combined: MealItem[] = [];
    const seen = new Set<string>();
    for (const m of [...rawMeals, ...plannerPool]) {
      if (!m?.title?.trim()) continue;
      const k = m.title.trim().toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      combined.push(m);
    }
    return buildThreeDayPantryPlan({
      goal,
      pantryItems,
      candidateMeals: combined,
      keptPlans: upcomingPlans,
      eatenHistory: plateHistory,
      savedMealTitles: savedMeals.map((s) => s.meal.title),
      prefs,
      rejectedByDate: rejectedPlanByDate,
    });
  }, [goal, pantryItems, rawMeals, plannerPool, upcomingPlans, plateHistory, savedMeals, prefs, rejectedPlanByDate]);

  // Resolve cached video previews for the 3-day plan cards (strictly cacheOnly: true -> 0 RapidAPI searches)
  useEffect(() => {
    const showingPlanCards =
      (activeSheet === 'calendar' && calendarSubTab === 'plan') ||
      (activeSheet === 'mama' && mamaThread.some((m) => m.showPlanCards));
    if (!showingPlanCards) return;

    let cancelled = false;
    const targets = threeDayPlan.slots
      .map((s) => s.meal)
      .filter((m): m is MealItem => Boolean(m));

    for (const meal of targets) {
      const feedCacheKey = `${meal.id}::${goal}`;
      const fromFeed = liveVideos[feedCacheKey]?.[0];
      if (fromFeed?.streamUrl) {
        if (planCardMedia[meal.id]?.status !== 'ready') {
          planVideoFetchedRef.current[meal.id] = true;
          setPlanCardMedia((prev) => ({
            ...prev,
            [meal.id]: {
              streamUrl: fromFeed.streamUrl,
              coverUrl: fromFeed.coverUrl,
              author: fromFeed.author,
              status: 'ready',
            },
          }));
        }
        continue;
      }

      if (planVideoFetchedRef.current[meal.id]) continue;
      planVideoFetchedRef.current[meal.id] = true;
      setPlanCardMedia((prev) => ({
        ...prev,
        [meal.id]: { streamUrl: '', coverUrl: '', author: '', status: 'loading' },
      }));

      fetch('/api/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dish: meal.title,
          ingredients: meal.ingredients.slice(0, 4).map(([name]) => name),
          goal,
          cacheOnly: true,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            json: {
              success?: boolean;
              video?: LiveVideoData | null;
            } | null
          ) => {
            if (cancelled) return;
            if (json?.success && json.video?.streamUrl) {
              setPlanCardMedia((prev) => ({
                ...prev,
                [meal.id]: {
                  streamUrl: json.video!.streamUrl,
                  coverUrl: json.video!.coverUrl || '',
                  author: json.video!.author || '',
                  status: 'ready',
                },
              }));
            } else {
              setPlanCardMedia((prev) => ({
                ...prev,
                [meal.id]: { streamUrl: '', coverUrl: '', author: '', status: 'none' },
              }));
            }
          }
        )
        .catch(() => {
          if (cancelled) return;
          setPlanCardMedia((prev) => ({
            ...prev,
            [meal.id]: { streamUrl: '', coverUrl: '', author: '', status: 'none' },
          }));
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeSheet, calendarSubTab, mamaThread, threeDayPlan.slots, goal, liveVideos, planCardMedia]);

  function playPlannedMealInFeed(meal: MealItem) {
    setActiveSheet(null);
    setCameraHomeOpen(false);
    setHasEnteredFeedOnce(true);
    setPausedIdx(null);

    const media = planCardMedia[meal.id];
    const cacheKey = `${meal.id}::${goal}`;
    if (media?.status === 'ready' && media.streamUrl) {
      fetchedVideoKeysRef.current[cacheKey] = true;
      cachedPoolKeysRef.current[cacheKey] = true;
      setLiveVideos((prev) =>
        prev[cacheKey]?.length
          ? prev
          : {
              ...prev,
              [cacheKey]: [
                {
                  streamUrl: media.streamUrl,
                  coverUrl: media.coverUrl,
                  author: media.author,
                },
              ],
            }
      );
      setVideoStatus((prev) => ({ ...prev, [cacheKey]: 'ready' }));
    }

    const existingIdx = meals.findIndex(
      (m) => m.id === meal.id || m.title.trim().toLowerCase() === meal.title.trim().toLowerCase()
    );
    if (existingIdx >= 0) {
      setActiveIndex(existingIdx);
      requestAnimationFrame(() => {
        const target = scrollerRef.current?.children[existingIdx] as HTMLElement | undefined;
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;
    }

    setRawMeals((prev) => {
      const filtered = prev.filter(
        (m) => m.id !== meal.id && m.title.trim().toLowerCase() !== meal.title.trim().toLowerCase()
      );
      return [meal, ...filtered];
    });
    setActiveIndex(0);
    requestAnimationFrame(() => {
      if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    });
  }

  const marketListItems = useMemo(() => {
    const inputs = [
      ...pickedBudgetMeals.map((m) => ({
        title: m.title,
        ingredients: m.ingredients,
        estCostUsd: m.estCostUsd,
      })),
      ...upcomingPlans
        .filter((p) => p.mode === 'home')
        .map((p) => ({ title: p.title, ingredients: p.ingredients })),
    ];
    const homeOwned =
      pantryItems.length > 0
        ? pantryItems.map((p) => p.name)
        : prefs.favoriteStaples || [];
    return buildWebSmartMarketList(inputs, homeOwned, prefs.country, userItemPrices);
  }, [
    pickedBudgetMeals,
    upcomingPlans,
    pantryItems,
    prefs.favoriteStaples,
    prefs.country,
    userItemPrices,
  ]);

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
        modeOverride?: KitchenFeedMode;
        pantryOverride?: PantryItemRecord[];
        budgetLocalOverride?: number | null;
        extraExclude?: string[];
        silentEcho?: boolean;
        veilLabel?: string;
      }
    ) => {
      const activePrefs = opts?.prefsOverride || prefs;
      const effectiveMode = opts?.modeOverride ?? feedMode;
      const effectivePantry = opts?.pantryOverride ?? pantryItems;
      const effectiveBudget =
        opts?.budgetLocalOverride !== undefined ? opts.budgetLocalOverride : activeBudgetLocal;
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
          mode: effectiveMode,
          goal: nextGoal,
          period: nextPeriod,
          country: activePrefs.country,
          cuisine: activePrefs.cuisineAnchor,
          gear: activePrefs.cookingGear,
          time: String(activePrefs.timeLimitMinutes),
          pantry: effectivePantry.map((p) => p.name).join('|'),
          ...(effectiveMode === 'budget' && effectiveBudget && effectiveBudget > 0
            ? { budgetLocal: String(effectiveBudget) }
            : {}),
          staples: (activePrefs.favoriteStaples || []).join(','),
          diet: (activePrefs.dietaryRestrictions || []).join(','),
          exclude: excludePool.join('|'),
        });
        const res = await fetch(`/api/feed?${qs.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as { meals?: MealItem[]; liveCount?: number };
        if (Array.isArray(json.meals) && json.meals.length > 0) {
          const seenSet = new Set(seenVideoIdsRef.current);
          setLiveVideos((prev) => {
            const nextMap: Record<string, LiveVideoData[]> = {};
            for (const [k, list] of Object.entries(prev)) {
              const unseen = list.filter((v) => !v.id || !seenSet.has(v.id));
              if (unseen.length > 0) {
                const seenPart = list.filter((v) => v.id && seenSet.has(v.id));
                nextMap[k] = [...unseen, ...seenPart];
              } else {
                delete fetchedVideoKeysRef.current[k];
              }
            }
            return nextMap;
          });
          setRawMeals(json.meals);
          lastPrefetchDeckLenRef.current = -1;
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
    [
      prefs,
      feedMode,
      pantryItems,
      activeBudgetLocal,
      period,
      seenTitles,
      goals,
      showToast,
      flashEcho,
      advanceTourIf,
    ]
  );

  const openPaywall = useCallback((reason: string) => {
    trackFunnelEvent('paywall_viewed');
    setPaywallReason(reason);
  }, []);

  const requestSelectGoal = useCallback(
    (
      nextGoal: GoalId,
      opts?: {
        prefsOverride?: KitchenPassPrefs;
        extraExclude?: string[];
        veilLabel?: string;
      }
    ) => {
      const hasPro = Boolean(opts?.prefsOverride ? opts.prefsOverride.isPro : prefs.isPro);
      if (!hasPro && isProOnlyGoal(nextGoal)) {
        setPopoverOpen(false);
        const targetLabel = goals.find((g) => g.id === nextGoal)?.label ?? 'Goal';
        openPaywall(
          `${targetLabel} meal plans are part of Mama Dish Pro. Daily Energy stays free forever.`
        );
        return;
      }
      void loadFeed(nextGoal, period, opts);
    },
    [prefs.isPro, goals, openPaywall, loadFeed, period]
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

  const loadMoreCtxRef = useRef({
    feedMode,
    goal,
    period,
    prefs,
    pantryItems,
    activeBudgetLocal,
    seenTitles,
    rawMeals,
  });
  loadMoreCtxRef.current = {
    feedMode,
    goal,
    period,
    prefs,
    pantryItems,
    activeBudgetLocal,
    seenTitles,
    rawMeals,
  };

  const loadMoreMeal = useCallback(async () => {
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const snap = loadMoreCtxRef.current;
    try {
      const res = await fetch('/api/feed/more', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: snap.feedMode,
          goal: snap.goal,
          period: snap.period,
          country: snap.prefs.country,
          pantryItems: snap.pantryItems.map((p) => p.name),
          budgetLocal: snap.feedMode === 'budget' ? snap.activeBudgetLocal : null,
          cuisineAnchor: snap.prefs.cuisineAnchor,
          cookingGear: snap.prefs.cookingGear,
          timeLimitMinutes: snap.prefs.timeLimitMinutes,
          favoriteStaples: snap.prefs.favoriteStaples,
          dietaryRestrictions: snap.prefs.dietaryRestrictions,
          seenTitles: Array.from(
            new Set([...snap.seenTitles, ...snap.rawMeals.map((m) => m.title)])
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
          if (additions.length > 0) {
            lastPrefetchDeckLenRef.current = -1;
            return [...prev, ...additions];
          }
          return prev;
        });
      }
    } catch {
      // silent
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (cameraHomeOpen || feedLoading) return;
    // Silently prefetch when 2 cards from the end (at most once per deck length so it never loops)
    if (
      meals.length > 0 &&
      safeIndex >= Math.max(0, meals.length - 2) &&
      lastPrefetchDeckLenRef.current !== meals.length
    ) {
      lastPrefetchDeckLenRef.current = meals.length;
      const raf = requestAnimationFrame(() => {
        void loadMoreMeal();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [cameraHomeOpen, feedLoading, safeIndex, meals.length, loadMoreMeal]);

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
        setQuantityEditorCtx(null);
        setAteConfirm(null);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        authModalStep ||
        scanOpen ||
        quantityEditorCtx ||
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
  }, [authModalStep, scanOpen, quantityEditorCtx, pickCandidate, celebration, paywallReason, stepSlide]);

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
      showToast('Removed bookmark');
      fetch(`/api/sync/saved-meals?id=${encodeURIComponent(meal.id)}`, {
        method: 'DELETE',
      }).catch(() => {});
    } else {
      setSavedMeals((prev) => [...prev, { key, meal, goalLabel }]);
      showToast('Bookmarked');
      trackFunnelEvent('meal_saved');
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

  function scheduleAteConfirmDismiss() {
    if (ateTimerRef.current) clearTimeout(ateTimerRef.current);
    ateTimerRef.current = setTimeout(() => {
      setAteConfirm(null);
    }, 6000);
  }

  function recordPlateAndCelebrate(
    dishName: string,
    verdictTag: string,
    delta: number,
    mealId?: string,
    estCostUsd?: number,
    source: 'home' | 'outside' = 'home',
    servingsCount = 1
  ) {
    advanceTourIf('ate');
    trackFunnelEvent('meal_ate');
    const matchedMeal =
      meals.find(
        (m) =>
          (mealId && m.id === mealId) ||
          m.title.toLowerCase() === dishName.trim().toLowerCase()
      ) ||
      rawMeals.find(
        (m) =>
          (mealId && m.id === mealId) ||
          m.title.toLowerCase() === dishName.trim().toLowerCase()
      ) ||
      null;

    const matchedCostUsd =
      typeof estCostUsd === 'number'
        ? estCostUsd
        : matchedMeal?.estCostUsd ?? 2.6;
    const localCost = convertMealCostNumeric(matchedCostUsd, prefs.country);
    const resolvedVerdict = source === 'outside' ? `Smart Order · ${verdictTag}` : verdictTag;
    const dateKey = todayKey();
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const calendarId = `cal_${stamp}`;
    const memoryId = `mem_${stamp}`;
    const decisionId = `dec_${stamp}`;

    const previousPantry = [...pantryItems];
    const previousSpentThisWeek = prefs.spentThisWeek || 0;
    const nextSpent = Number((previousSpentThisWeek + localCost).toFixed(2));

    const deduction =
      source === 'home' && matchedMeal
        ? deductMealFromPantry(previousPantry, matchedMeal, servingsCount)
        : { nextPantry: previousPantry, deductions: [], summaryNote: '' };

    if (deduction.deductions.length > 0) {
      setPantryItems(deduction.nextPantry);
    }

    setPlateHistory((prev) => [
      ...prev,
      {
        id: calendarId,
        dishName,
        verdictTag: resolvedVerdict,
        goalDelta: delta,
        dateKey,
        source,
      },
    ]);
    setPrefs((prev) => ({
      ...prev,
      spentThisWeek: nextSpent,
    }));
    setMamaHappy(true);
    setTimeout(() => setMamaHappy(false), 2400);
    setActiveSheet(null);

    const pantryChangeNote =
      deduction.deductions.length > 0
        ? `; pantry left: ${deduction.deductions
            .slice(0, 4)
            .map((d) => `${d.name} ${d.afterQty}`)
            .join(', ')}`
        : '';
    const memoryText = `Ate ${dishName} on ${dateKey} (${
      source === 'outside' ? 'ordered out' : 'cooked at home'
    }${pantryChangeNote}).`.slice(0, 275);

    const confirmation: AteConfirmationState = {
      calendarId,
      memoryId,
      decisionId,
      mealId: mealId || matchedMeal?.id || `log-${stamp}`,
      dishTitle: dishName,
      dateKey,
      source,
      previousSpentThisWeek,
      previousPantry,
      nextPantry: deduction.nextPantry,
      deductions: deduction.deductions,
      summaryNote:
        deduction.summaryNote ||
        (source === 'outside'
          ? 'Added to calendar & Mama memory'
          : previousPantry.length > 0
          ? 'Added to calendar & Mama memory'
          : 'Added to calendar · Pantry empty'),
    };

    lastAteByTitleRef.current[dishName.trim().toLowerCase()] = confirmation;
    setAteConfirm(confirmation);
    scheduleAteConfirmDismiss();

    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(deduction.deductions.length > 0 ? { pantry: deduction.nextPantry } : {}),
        preferences: { spentThisWeek: nextSpent },
        calendarEntry: {
          id: calendarId,
          dateKey,
          mealId: mealId || matchedMeal?.id || null,
          dishTitle: dishName,
          status: source === 'outside' ? 'ordered' : 'cooked',
          source,
          goalDelta: delta,
          verdictTag: resolvedVerdict,
          cookTimeMinutes: matchedMeal?.time ?? null,
          ingredients: matchedMeal?.ingredients ?? null,
        },
        memory: {
          id: memoryId,
          kind: 'ate_meal',
          text: memoryText,
        },
        decision: {
          id: decisionId,
          dishId: mealId || matchedMeal?.id || `log-${stamp}`,
          dishTitle: dishName,
          action: source === 'outside' ? 'ordered' : 'cooked',
          mealCost: localCost,
        },
      }),
    }).catch(() => {});
  }

  function handleTapAteOnRail(meal: MealItem) {
    advanceTourIf('ate');
    trackFunnelEvent('meal_ate');
    const titleKey = meal.title.trim().toLowerCase();
    const todayMatch = plateHistory
      .slice()
      .reverse()
      .find((p) => p.dateKey === todayKey() && p.dishName.trim().toLowerCase() === titleKey);

    if (todayMatch) {
      const savedSnap = lastAteByTitleRef.current[titleKey];
      const promptState: AteConfirmationState = savedSnap
        ? { ...savedSnap, alreadyLoggedPrompt: true }
        : {
            calendarId: todayMatch.id,
            memoryId: '',
            decisionId: '',
            mealId: meal.id,
            dishTitle: meal.title,
            dateKey: todayMatch.dateKey,
            source: todayMatch.source || 'home',
            previousSpentThisWeek: prefs.spentThisWeek || 0,
            previousPantry: pantryItems,
            nextPantry: pantryItems,
            deductions: [],
            summaryNote: 'Already on your calendar today',
            alreadyLoggedPrompt: true,
          };
      setAteConfirm(promptState);
      scheduleAteConfirmDismiss();
      return;
    }

    recordPlateAndCelebrate(meal.title, goalLabel, 34, meal.id, meal.estCostUsd, 'home', 1);
  }

  function handleUndoAte(snap: AteConfirmationState) {
    if (ateTimerRef.current) clearTimeout(ateTimerRef.current);
    setAteConfirm(null);
    delete lastAteByTitleRef.current[snap.dishTitle.trim().toLowerCase()];

    setPlateHistory((prev) => prev.filter((p) => p.id !== snap.calendarId));
    const restorePantry = snap.deductions.length > 0;
    if (restorePantry) {
      setPantryItems(snap.previousPantry);
    }
    setPrefs((prev) => ({
      ...prev,
      spentThisWeek: snap.previousSpentThisWeek,
    }));
    showToast('Undone');

    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(restorePantry ? { pantry: snap.previousPantry } : {}),
        preferences: { spentThisWeek: snap.previousSpentThisWeek },
        deleteCalendarId: snap.calendarId,
        ...(snap.memoryId ? { deleteMemoryId: snap.memoryId } : {}),
        ...(snap.decisionId ? { deleteDecisionId: snap.decisionId } : {}),
      }),
    }).catch(() => {});
  }

  function openPickDice(maxMealBudgetLocal?: number) {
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
    userOpenedCameraRef.current = true;
    trackFunnelEvent('scan_started');
    setCameraHomeOpen(true);
  }

  function togglePickBudgetMeal(meal: MealItem) {
    setPickedBudgetMeals((prev) => {
      const exists = prev.some((m) => m.id === meal.id);
      if (exists) {
        showToast('Removed from list');
        return prev.filter((m) => m.id !== meal.id);
      }
      showToast('Added to list');
      return [...prev, meal];
    });
  }

  function planMealOnWeb(
    meal: MealItem,
    targetDateKey: string,
    mode: 'home' | 'outside' = 'home'
  ) {
    const planId = `wplan_${targetDateKey}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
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
          id: planId,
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
    showToast(`Kept for ${readableWebDate(targetDateKey)}`);
    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        calendarEntry: {
          id: planId,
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

  function handleAnotherPlanSuggestion(slot: ThreeDayPlanSlot) {
    if (!slot.meal) return;
    const rejectedTitle = slot.meal.title;
    setRejectedPlanByDate((prev) => {
      const existing = prev[slot.dateKey] || [];
      if (existing.includes(rejectedTitle)) return prev;
      return {
        ...prev,
        [slot.dateKey]: [...existing, rejectedTitle],
      };
    });
  }

  function handleRemoveKeptPlan(planId: string) {
    setPlannedMeals((prev) => prev.filter((x) => x.id !== planId));
    showToast('Removed from calendar');
    fetch('/api/sync/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deleteCalendarId: planId }),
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
          else if (act.type === 'LOG_ATE_DISH' && activeMeal) {
            recordPlateAndCelebrate(
              activeMeal.title,
              goalLabel,
              34,
              activeMeal.id,
              activeMeal.estCostUsd,
              'home',
              1
            );
          }
          else if (act.type === 'OPEN_PLANNER') {
            setCalendarSubTab('plan');
            setActiveSheet('calendar');
          }
          else if (act.type === 'PICK_RANDOM') openPickDice();
          else if (
            act.type === 'SET_GOAL' &&
            typeof act.goal === 'string' &&
            goals.some((g) => g.id === act.goal)
          ) {
            requestSelectGoal(act.goal);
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
    setMamaQuickReplies([
      'Can I make this?',
      'Swap missing item',
      '3-day plan',
    ]);
    const pantryNote =
      pantryItems.length > 0
        ? ` · ${pantryItems.length} in pantry`
        : '';
    setMamaThread([
      {
        role: 'mama',
        text: target
          ? `Watching ${target.title}${pantryNote}. Ask about swaps, what you have, or your 3-day plan.`
          : `Ready${pantryNote}. Ask about swaps, what you ate, or your 3-day plan.`,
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
      openPaywall(
        "You've used today's 5 free Mama chats. Upgrade to Mama Dish Pro for unlimited swaps & live coaching."
      );
      return;
    }

    trackFunnelEvent('mama_chat');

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
          dishCaption: targetMeal?.tag,
          dishTimeMinutes: targetMeal?.time,
          dishIngredients: targetMeal?.ingredients,
          dishSteps: targetMeal?.steps,
          streak,
          todayPct,
          history: priorHistory,
          clientContext: {
            pantry: pantryItems,
            keptPlans: upcomingPlans.map((p) => ({
              dateKey: p.dateKey,
              title: p.title,
              mode: p.mode,
            })),
            eatenMeals: plateHistory
              .slice(-10)
              .reverse()
              .map((p) => ({
                dateKey: p.dateKey,
                dishName: p.dishName,
                source: p.source,
              })),
            savedTitles: savedMeals.map((s) => s.meal.title),
            tastes: {
              cuisineAnchor: prefs.cuisineAnchor,
              cookingGear: prefs.cookingGear,
              timeLimitMinutes: prefs.timeLimitMinutes,
              dietaryRestrictions: prefs.dietaryRestrictions,
              favoriteStaples: prefs.favoriteStaples,
              neverShowDishes: prefs.neverShowDishes,
            },
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        reply?: unknown;
        actions?: MamaClientAction[];
        quickReplies?: unknown[];
        showPlanCards?: boolean;
      };
      const reply =
        typeof json.reply === 'string' && json.reply.trim()
          ? json.reply.trim()
          : 'Keep oil light and stay steady on your plan.';
      setMamaThread((prev) => [
        ...prev.slice(0, -1),
        { role: 'mama', text: reply, showPlanCards: Boolean(json.showPlanCards) },
      ]);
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

  const todayKeptMeal = useMemo(() => {
    const tk = todayKey();
    return upcomingPlans.find((p) => p.dateKey === tk) || null;
  }, [upcomingPlans]);

  const pantrySuggestion = useMemo(() => {
    if (pantryItems.length === 0) return null;
    if (pantryItems.length <= 2) {
      return `${pantryItems.length} item${pantryItems.length === 1 ? '' : 's'} left · Top up`;
    }
    let newestTs = 0;
    for (const item of pantryItems) {
      const raw = item.updatedAt || item.addedAt;
      if (!raw) continue;
      const ts = new Date(raw).getTime();
      if (Number.isFinite(ts) && ts > newestTs) newestTs = ts;
    }
    if (newestTs > 0) {
      const days = Math.floor((Date.now() - newestTs) / (1000 * 60 * 60 * 24));
      if (days >= 5) {
        return `${days}d since scan · Top up`;
      }
    }
    return null;
  }, [pantryItems]);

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

        {feedMode === 'budget' && activeBudgetLocal !== null && (
          <button
            type="button"
            className={`${styles.sideNavBtn} ${activeSheet === 'budget' ? styles.sideNavBtnActive : ''}`}
            onClick={() => setActiveSheet((cur) => (cur === 'budget' ? null : 'budget'))}
          >
            <ShoppingBag size={20} />
            <span className={styles.sideLabel}>
              List{pickedBudgetMeals.length ? ` (${pickedBudgetMeals.length})` : ''}
            </span>
          </button>
        )}

        <button
          type="button"
          className={`${styles.sideNavBtn} ${activeSheet === 'saved' ? styles.sideNavBtnActive : ''}`}
          onClick={() => setActiveSheet((cur) => (cur === 'saved' ? null : 'saved'))}
        >
          <Bookmark size={20} />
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
          className={styles.sideNavBtn}
          onClick={() => openPickDice()}
        >
          <Dices size={19} />
          <span className={styles.sideLabel}>Pick for me</span>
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
          {goals.map((g) => {
            const locked = !prefs.isPro && isProOnlyGoal(g.id);
            const active = !locked && goal === g.id;
            return (
              <button
                key={g.id}
                type="button"
                className={`${styles.sideGoalBtn} ${active ? styles.sideGoalBtnActive : ''}`}
                onClick={() => requestSelectGoal(g.id)}
              >
                <span>{g.label}</span>
                {locked ? (
                  <Lock size={12.5} style={{ opacity: 0.58, flexShrink: 0 }} />
                ) : (
                  active && todayPct > 0 && <span>{todayPct}%</span>
                )}
              </button>
            );
          })}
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
              style={{ flexShrink: 0 }}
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
            {feedMode === 'budget' && activeBudgetLocal !== null && (
              <button
                type="button"
                className={pickedBudgetMeals.length > 0 ? styles.glassPill : styles.glassCircle}
                aria-label="Shopping list"
                title="Shopping list"
                style={
                  pickedBudgetMeals.length > 0
                    ? { padding: '0 9px', gap: 4, height: 34 }
                    : undefined
                }
                onClick={() => setActiveSheet((c) => (c === 'budget' ? null : 'budget'))}
              >
                <ShoppingBag size={14} color="#D9E5C3" />
                {pickedBudgetMeals.length > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 800 }}>{pickedBudgetMeals.length}</span>
                )}
              </button>
            )}

            <button
              type="button"
              className={savedMeals.length > 0 ? styles.glassPill : styles.glassCircle}
              aria-label="Bookmarked dishes"
              style={
                savedMeals.length > 0
                  ? { padding: '0 9px', gap: 4, height: 34 }
                  : undefined
              }
              onClick={() => setActiveSheet((c) => (c === 'saved' ? null : 'saved'))}
            >
              <Bookmark
                size={14}
                fill={savedMeals.length > 0 ? '#F3D98B' : 'none'}
                color={savedMeals.length > 0 ? '#F3D98B' : '#FFFCF7'}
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

        {/* Quiet single pill: Today's kept meal OR gentle non-blocking top-up suggestion (never forces camera) */}
        {!cameraHomeOpen &&
          !popoverOpen &&
          !periodMenuOpen &&
          !activeSheet &&
          (todayKeptMeal || (pantrySuggestion && !pantryNudgeDismissed)) && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(env(safe-area-inset-top, 0px) + 50px)',
                left: 12,
                right: 12,
                zIndex: 28,
                display: 'flex',
                justifyContent: 'flex-start',
                pointerEvents: 'none',
              }}
            >
              {todayKeptMeal ? (
                <button
                  type="button"
                  onClick={() => {
                    const matched = meals.find(
                      (m) => m.title.toLowerCase() === todayKeptMeal.title.toLowerCase()
                    );
                    if (matched) {
                      openRecipeFor(matched);
                    } else {
                      setCalendarSubTab('plan');
                      setActiveSheet('calendar');
                    }
                  }}
                  style={{
                    pointerEvents: 'auto',
                    maxWidth: 'calc(100% - 16px)',
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border: '1px solid rgba(217, 229, 195, 0.3)',
                    background: 'rgba(18, 22, 15, 0.78)',
                    backdropFilter: 'blur(12px)',
                    color: '#EEF5E3',
                    fontSize: 12,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  <span style={{ color: '#D9E5C3', fontWeight: 800 }}>Today:</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {todayKeptMeal.title}
                  </span>
                </button>
              ) : (
                <div
                  style={{
                    pointerEvents: 'auto',
                    height: 30,
                    padding: '0 6px 0 11px',
                    borderRadius: 999,
                    border: '1px solid rgba(243, 217, 139, 0.35)',
                    background: 'rgba(24, 22, 14, 0.8)',
                    backdropFilter: 'blur(12px)',
                    color: '#F3D98B',
                    fontSize: 12,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <button
                    type="button"
                    onClick={openScanModal}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'inherit',
                      font: 'inherit',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    <ScanLine size={12} />
                    <span>{pantrySuggestion}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss scan suggestion"
                    onClick={() => setPantryNudgeDismissed(true)}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      border: 'none',
                      background: 'rgba(255, 255, 255, 0.08)',
                      color: '#F3D98B',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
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
              {goals.map((g) => {
                const locked = !prefs.isPro && isProOnlyGoal(g.id);
                const active = !locked && goal === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`${styles.popoverChip} ${active ? styles.popoverChipActive : ''}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      opacity: locked ? 0.85 : 1,
                    }}
                    onClick={() =>
                      requestSelectGoal(g.id, {
                        veilLabel: `Tuning to ${g.label}...`,
                      })
                    }
                  >
                    <span>{g.shortLabel || g.label}</span>
                    {locked && <Lock size={10.5} style={{ opacity: 0.75 }} />}
                  </button>
                );
              })}
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#D9E5C3', textTransform: 'uppercase' }}>
                  {streak > 0 ? `${streak}-day streak` : 'This week'}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className={styles.relogBtn}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onClick={() => {
                      setPopoverOpen(false);
                      openPickDice();
                    }}
                  >
                    <Dices size={12} />
                    <span>Pick</span>
                  </button>
                  <button
                    type="button"
                    className={styles.relogBtn}
                    onClick={() => {
                      setPopoverOpen(false);
                      setCalendarSubTab('plan');
                      setActiveSheet('calendar');
                    }}
                  >
                    Plan &amp; Calendar
                  </button>
                </div>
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
                      onClick={() => {
                        setPlateHistory((prev) => prev.filter((item) => item.id !== p.id));
                        fetch('/api/sync/state', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ deleteCalendarId: p.id }),
                        }).catch(() => {});
                      }}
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
            const rawCover = live?.coverUrl || meal.poster;
            const hasRealCover =
              isRealVideoCoverUrl(rawCover) && !failedCovers[rawCover];
            const posterSrc = hasRealCover ? rawCover : '';
            const handle = live?.author || meal.author;
            const saveKey = `${meal.id}::${goal}`;
            const isSaved = savedMeals.some((s) => s.key === saveKey);
            const isAteToday = plateHistory.some(
              (p) =>
                p.dateKey === todayKey() &&
                p.dishName.trim().toLowerCase() === meal.title.trim().toLowerCase()
            );
            const isPaused = pausedIdx === idx;
            const localAmt =
              typeof meal.estCostLocal === 'number' && meal.estCostLocal > 0
                ? formatCurrencyAmount(meal.estCostLocal, prefs.country)
                : formatLocalMealCost(meal.estCostUsd, prefs.country);

            return (
              <section key={`${meal.id}-${goal}`} className={styles.slide}>
                {hasRealCover && (
                  <div
                    className={styles.ambient}
                    style={{ backgroundImage: `url("${posterSrc.replace(/"/g, '%22')}")` }}
                  />
                )}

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
                      {/* Always ground with signature Mama Porcelain Plate & Bowl Icon Placeholder */}
                      <MamaPlatePlaceholder variant="dark" />
                      {hasRealCover && (
                        <img
                          src={posterSrc}
                          alt={meal.title}
                          className={styles.posterImg}
                          onError={() =>
                            setFailedCovers((prev) => ({ ...prev, [posterSrc]: true }))
                          }
                        />
                      )}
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
                          poster={posterSrc || undefined}
                          className={styles.videoEl}
                          autoPlay={idx === safeIndex}
                          loop
                          muted
                          playsInline
                          preload={
                            idx >= safeIndex && idx <= safeIndex + 2 ? 'auto' : 'metadata'
                          }
                          onLoadStart={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: true }))
                          }
                          onWaiting={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: true }))
                          }
                          onCanPlay={() =>
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }))
                          }
                          onPlaying={() => {
                            startedPlaybackKeysRef.current[cacheKey] = true;
                            sameUrlRetryKeysRef.current[cacheKey] = 0;
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }));
                          }}
                          onError={(e) => {
                            const vidEl = e.currentTarget;
                            const hadStarted =
                              Boolean(startedPlaybackKeysRef.current[cacheKey]) ||
                              vidEl.currentTime > 0.25;

                            // Never rip away or swap a video the user is already mid-watch on.
                            // Quietly retry the SAME clip URL at the same timestamp on transient drops.
                            if (hadStarted) {
                              const retries = sameUrlRetryKeysRef.current[cacheKey] || 0;
                              if (retries < 2) {
                                sameUrlRetryKeysRef.current[cacheKey] = retries + 1;
                                const resumeAt = vidEl.currentTime;
                                setBufferingIdx((prev) => ({ ...prev, [idx]: true }));
                                const delayMs = retries === 0 ? 450 : 1200;
                                window.setTimeout(() => {
                                  const el = videoRefs.current[idx];
                                  if (!el) return;
                                  const restore = () => {
                                    if (resumeAt > 0 && Number.isFinite(resumeAt)) {
                                      try {
                                        el.currentTime = resumeAt;
                                      } catch {}
                                    }
                                    if (activeIndexRef.current === idx && !isModalBlockingVideo) {
                                      el.play().catch(() => {});
                                    }
                                  };
                                  el.addEventListener('loadedmetadata', restore, { once: true });
                                  el.load();
                                }, delayMs);
                              } else {
                                setBufferingIdx((prev) => ({ ...prev, [idx]: false }));
                              }
                              return;
                            }

                            // Clip never started playing (e.g., expired signed URL on initial load):
                            // swap to next alternate or fetch a fresh live URL once (outside state updater!).
                            setBufferingIdx((prev) => ({ ...prev, [idx]: false }));
                            const currentList = liveVideosRef.current[cacheKey];
                            if (currentList && currentList.length > 1) {
                              setLiveVideos((prev) => {
                                const list = prev[cacheKey];
                                if (!list || list.length <= 1) return prev;
                                return { ...prev, [cacheKey]: list.slice(1) };
                              });
                              return;
                            }

                            setLiveVideos((prev) => {
                              if (!(cacheKey in prev)) return prev;
                              const copy = { ...prev };
                              delete copy[cacheKey];
                              return copy;
                            });
                            if (!autoRefreshedVideoKeysRef.current[cacheKey]) {
                              autoRefreshedVideoKeysRef.current[cacheKey] = true;
                              requestLiveVideo(meal, true);
                              return;
                            }
                            setVideoStatus((s) => ({ ...s, [cacheKey]: 'failed' }));
                            setVideoErrorReason((r) => ({
                              ...r,
                              [cacheKey]: cachedPoolKeysRef.current[cacheKey]
                                ? 'cache_only'
                                : 'unavailable',
                            }));
                          }}
                          onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            if (v.currentTime > 0.25) {
                              startedPlaybackKeysRef.current[cacheKey] = true;
                            }
                            if (!v.duration || !Number.isFinite(v.duration)) return;
                            const pct = Math.min(100, (v.currentTime / v.duration) * 100);
                            setProgressMap((prev) => ({ ...prev, [idx]: pct }));
                          }}
                        />
                      )}
                      <div className={styles.videoGrad} />

                      {/* Subtle bottom shimmer while resolving/buffering — zero scattered center text */}
                      {(() => {
                        const vState = videoStatus[cacheKey];
                        const isFetchingVideo = !videoSrc && vState !== 'failed';
                        const isBufferingStream = Boolean(videoSrc && bufferingIdx[idx]);
                        const showLoading = idx === safeIndex && !isPaused && (isFetchingVideo || isBufferingStream);
                        const failReason = videoErrorReason[cacheKey];
                        const showRetry =
                          idx === safeIndex &&
                          !videoSrc &&
                          vState === 'failed' &&
                          failReason !== 'cache_only';

                        if (showLoading) {
                          return <div className={styles.bufferLine} />;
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
                                <span>Retry video</span>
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
                          <Bookmark size={82} fill="#F3D98B" color="#F3D98B" />
                        </div>
                      )}

                      {isPaused && (
                        <div className={styles.pauseBadge}>
                          <div className={styles.pauseIconWrap}>
                            <Play size={24} fill="currentColor" />
                          </div>
                        </div>
                      )}

                      {/* One Sleek Dish Capsule matching Mobile 01_YourDailyEdit.tsx */}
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
                              {meal.time} min · {localAmt}
                            </p>
                          </div>
                          <span className={styles.capsuleActions}>
                            {feedMode === 'budget' && activeBudgetLocal !== null && (() => {
                              const picked = pickedBudgetMeals.some((m) => m.id === meal.id);
                              return (
                                <span
                                  role="button"
                                  aria-label={picked ? 'Remove from shopping list' : 'Add to shopping list'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    togglePickBudgetMeal(meal);
                                  }}
                                  style={{
                                    height: 30,
                                    padding: '0 10px',
                                    borderRadius: 15,
                                    background: picked ? '#58673A' : 'rgba(255, 255, 255, 0.14)',
                                    border: picked
                                      ? '1px solid rgba(217, 229, 195, 0.55)'
                                      : '1px solid rgba(255, 255, 255, 0.18)',
                                    color: '#FFFFFF',
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                >
                                  {picked ? <Check size={12} /> : null}
                                  <span>{picked ? 'Added' : '+ List'}</span>
                                </span>
                              );
                            })()}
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
                            <ChevronRight size={15} style={{ opacity: 0.72, marginLeft: -2 }} />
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

                  {/* Right Thumb Rail: Mama · Scan · Save · Ate · Sound */}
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
                        <ScanLine size={19} />
                      </span>
                      <span>Scan</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      aria-label={isSaved ? `Remove bookmark for ${meal.title}` : `Bookmark ${meal.title}`}
                      aria-pressed={isSaved}
                      onClick={() => toggleSave(meal)}
                    >
                      <span
                        className={`${styles.railCircle} ${isSaved ? styles.railCircleSaved : ''}`}
                      >
                        <Bookmark size={19} fill={isSaved ? '#F3D98B' : 'none'} />
                      </span>
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      aria-label={`I ate ${meal.title}`}
                      aria-pressed={isAteToday}
                      onClick={() => handleTapAteOnRail(meal)}
                    >
                      <span
                        data-tour={idx === safeIndex ? 'ate-btn' : undefined}
                        className={`${styles.railCircle} ${
                          isAteToday ? styles.railCircleAteActive : styles.railCircleAte
                        }`}
                      >
                        <PlateWithCheckIcon size={21} />
                      </span>
                      <span>Ate</span>
                    </button>

                    <button
                      type="button"
                      className={styles.railBtn}
                      aria-label={muted ? 'Unmute video' : 'Mute video'}
                      onClick={() => {
                        setMuted((m) => {
                          showToast(!m ? 'Muted' : 'Sound on');
                          return !m;
                        });
                      }}
                    >
                      <span className={`${styles.railCircle} ${styles.railCircleSmall}`}>
                        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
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

        {/* Compact single-line pill after tapping "Ate" */}
        {!cameraHomeOpen && ateConfirm && (
          <div
            role="status"
            aria-live="polite"
            className={styles.ateConfirmBar}
          >
            <span className={styles.ateConfirmLabel}>
              <Check size={14} color="#D9E5C3" strokeWidth={2.6} />
              <span>{ateConfirm.alreadyLoggedPrompt ? 'Logged today' : 'Logged'}</span>
            </span>
            <div className={styles.ateConfirmActions}>
              <button
                type="button"
                className={styles.ateBtnGhost}
                onClick={() => handleUndoAte(ateConfirm)}
              >
                Undo
              </button>
              {ateConfirm.alreadyLoggedPrompt && activeMeal && (
                <button
                  type="button"
                  className={styles.ateBtnGhost}
                  onClick={() =>
                    recordPlateAndCelebrate(
                      activeMeal.title,
                      goalLabel,
                      34,
                      activeMeal.id,
                      activeMeal.estCostUsd,
                      'home',
                      1
                    )
                  }
                >
                  +1
                </button>
              )}
              <button
                type="button"
                className={styles.ateBtnPrimary}
                onClick={() => {
                  if (ateTimerRef.current) clearTimeout(ateTimerRef.current);
                  const snap = ateConfirm;
                  setAteConfirm(null);
                  setQuantityEditorCtx({
                    dishTitle: snap.dishTitle,
                    deductions: snap.deductions,
                  });
                }}
              >
                Edit quantities
              </button>
            </div>
          </div>
        )}

      </main>

      {/* ===== DOCKED RIGHT DRAWER: BUDGET SHOPPING LIST (never pinned over bottom of video) ===== */}
      {activeSheet === 'budget' && activeBudgetLocal !== null && (
        <div className={styles.backdrop} onClick={() => setActiveSheet(null)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sheetHead}>
              <div>
                <h2 className={styles.sheetTitle}>Shopping List</h2>
                <p className={styles.sheetSub}>
                  {formatCurrencyAmount(activeBudgetLocal, prefs.country)} budget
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
              <BudgetShoppingDock
                asDrawerContent
                countryId={prefs.country}
                budgetLocal={activeBudgetLocal}
                pickedMeals={pickedBudgetMeals}
                pantryNames={pantryItems.map((p) => p.name)}
                userItemPrices={userItemPrices}
                onSaveItemPrice={async (record) => {
                  setUserItemPrices((prev) => {
                    const filtered = prev.filter(
                      (p) =>
                        !(
                          p.itemKey.toLowerCase() === record.itemKey.toLowerCase() &&
                          p.unit.toLowerCase() === record.unit.toLowerCase() &&
                          p.country.toUpperCase() === record.country.toUpperCase() &&
                          p.currencyCode.toUpperCase() === record.currencyCode.toUpperCase()
                        )
                    );
                    return [record, ...filtered];
                  });
                  try {
                    const res = await fetch('/api/sync/prices', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(record),
                    });
                    const json = (await res.json().catch(() => ({}))) as {
                      success?: boolean;
                      prices?: UserItemPriceRecord[];
                      error?: string;
                    };
                    if (!res.ok || !json.success) {
                      return {
                        ok: false,
                        error: json.error || 'Could not save your item price to storage.',
                      };
                    }
                    if (Array.isArray(json.prices)) {
                      setUserItemPrices(json.prices);
                    }
                    return { ok: true };
                  } catch {
                    return {
                      ok: false,
                      error: 'Network error while saving your price. Try again.',
                    };
                  }
                }}
                onResetItemPrice={async (filter) => {
                  setUserItemPrices((prev) =>
                    prev.filter(
                      (p) =>
                        !(
                          p.itemKey.toLowerCase() === filter.itemKey.toLowerCase() &&
                          p.unit.toLowerCase() === filter.unit.toLowerCase() &&
                          p.country.toUpperCase() === filter.country.toUpperCase() &&
                          p.currencyCode.toUpperCase() === filter.currencyCode.toUpperCase()
                        )
                    )
                  );
                  try {
                    const res = await fetch('/api/sync/prices', {
                      method: 'DELETE',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(filter),
                    });
                    const json = (await res.json().catch(() => ({}))) as {
                      success?: boolean;
                      prices?: UserItemPriceRecord[];
                      error?: string;
                    };
                    if (!res.ok || !json.success) {
                      return { ok: false, error: json.error || 'Could not reset that price.' };
                    }
                    if (Array.isArray(json.prices)) {
                      setUserItemPrices(json.prices);
                    }
                    return { ok: true };
                  } catch {
                    return { ok: false, error: 'Network error while resetting price.' };
                  }
                }}
                onRemoveMeal={(mealId) =>
                  setPickedBudgetMeals((prev) => prev.filter((m) => m.id !== mealId))
                }
                onEditBudget={() => {
                  setActiveSheet(null);
                  setCameraHomeOpen(true);
                }}
                onScanShoppedFood={() => {
                  setActiveSheet(null);
                  setCameraHomeOpen(true);
                }}
              />
            </div>
          </div>
        </div>
      )}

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
                      recipeViewMode,
                      portions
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

      {/* ===== DOCKED RIGHT DRAWER: 3-DAY PANTRY PLAN & CALENDAR ===== */}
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
                  <h2 className={styles.sheetTitle}>
                    {calendarSubTab === 'plan' ? '3-Day Plan' : goalLabel}
                  </h2>
                  <p className={styles.sheetSub}>
                    {calendarSubTab === 'plan' ? goalLabel : calMonthName}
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

              {/* Clean underline tabs: 3-Day Plan | Calendar */}
              <div
                style={{
                  display: 'flex',
                  gap: 18,
                  borderBottom: '1px solid rgba(255,252,247,0.12)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setCalendarSubTab('plan')}
                  style={{
                    padding: '6px 0 8px',
                    background: 'none',
                    border: 'none',
                    borderBottom:
                      calendarSubTab === 'plan'
                        ? '2px solid #F8F5EF'
                        : '2px solid transparent',
                    fontSize: 13,
                    fontWeight: calendarSubTab === 'plan' ? 700 : 500,
                    cursor: 'pointer',
                    color:
                      calendarSubTab === 'plan'
                        ? '#F8F5EF'
                        : 'rgba(255,252,247,0.58)',
                  }}
                >
                  3-Day Plan
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarSubTab('month')}
                  style={{
                    padding: '6px 0 8px',
                    background: 'none',
                    border: 'none',
                    borderBottom:
                      calendarSubTab === 'month'
                        ? '2px solid #F8F5EF'
                        : '2px solid transparent',
                    fontSize: 13,
                    fontWeight: calendarSubTab === 'month' ? 700 : 500,
                    cursor: 'pointer',
                    color:
                      calendarSubTab === 'month'
                        ? '#F8F5EF'
                        : 'rgba(255,252,247,0.58)',
                  }}
                >
                  Calendar
                </button>
              </div>

              {calendarSubTab === 'plan' ? (
                <div className={styles.sheetScroll}>
                  <ThreeDayPlanCards
                    slots={threeDayPlan.slots}
                    lowStockLabels={threeDayPlan.lowStockWarnings.map((w) => w.label)}
                    mediaByMealId={planCardMedia}
                    onPlayMeal={playPlannedMealInFeed}
                    onKeepSlot={(slot) => {
                      if (slot.meal) planMealOnWeb(slot.meal, slot.dateKey, 'home');
                    }}
                    onAnotherSlot={handleAnotherPlanSuggestion}
                    onRemoveKept={handleRemoveKeptPlan}
                  />
                </div>
              ) : (
                <>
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
                      openPaywall(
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
                      aria-label="Remove planned meal"
                      onClick={() => handleRemoveKeptPlan(plan.id)}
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
                    <button
                      type="button"
                      title="Mark eaten"
                      onClick={() => {
                        setPlannedMeals((prev) => prev.filter((x) => x.id !== plan.id));
                        fetch('/api/sync/state', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ deleteCalendarId: plan.id }),
                        }).catch(() => {});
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
                      onClick={() => {
                        setPlateHistory((prev) => prev.filter((x) => x.id !== p.id));
                        fetch('/api/sync/state', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ deleteCalendarId: p.id }),
                        }).catch(() => {});
                      }}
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
                </>
              )}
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
                    ? `From ${pickedBudgetMeals.length + upcomingPlans.filter((p) => p.mode === 'home').length} planned dishes`
                    : `${savedMeals.length} bookmarked${user ? ' · synced' : ''}`}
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
                      Tap Save on any video (or double-tap) to bookmark dishes you want to revisit later.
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
                      .map((entry) => {
                        const liveThumb = liveVideos[entry.key]?.[0]?.coverUrl;
                        const rawThumb = liveThumb || entry.meal.poster;
                        const thumbSrc =
                          isRealVideoCoverUrl(rawThumb) && !failedCovers[rawThumb]
                            ? rawThumb
                            : MAMA_PLACEHOLDER_ASSET;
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
                                  if (!e.currentTarget.src.endsWith(MAMA_PLACEHOLDER_ASSET)) {
                                    e.currentTarget.src = MAMA_PLACEHOLDER_ASSET;
                                  }
                                }}
                                style={{
                                  width: 50,
                                  height: 62,
                                  borderRadius: 11,
                                  objectFit: 'cover',
                                  flexShrink: 0,
                                  background: '#F4EFE6',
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
                              title="Remove bookmark"
                              onClick={() => {
                                setSavedMeals((prev) =>
                                  prev.filter((s) => s.key !== entry.key)
                                );
                                showToast('Removed bookmark');
                                fetch(
                                  `/api/sync/saved-meals?id=${encodeURIComponent(entry.meal.id)}`,
                                  { method: 'DELETE' }
                                ).catch(() => {});
                              }}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                border: '1px solid rgba(243, 217, 139, 0.32)',
                                background: 'rgba(243, 217, 139, 0.12)',
                                color: '#F3D98B',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <Bookmark size={14} fill="#F3D98B" />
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
                  style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <div
                    className={`${styles.bubble} ${
                      msg.role === 'mama' ? styles.bubbleMama : styles.bubbleUser
                    }`}
                  >
                    {String(msg.text ?? '')}
                  </div>
                  {msg.showPlanCards && (
                    <ThreeDayPlanCards
                      compact
                      slots={threeDayPlan.slots}
                      lowStockLabels={threeDayPlan.lowStockWarnings.map((w) => w.label)}
                      mediaByMealId={planCardMedia}
                      onPlayMeal={playPlannedMealInFeed}
                      onKeepSlot={(slot) => {
                        if (slot.meal) planMealOnWeb(slot.meal, slot.dateKey, 'home');
                      }}
                      onAnotherSlot={handleAnotherPlanSuggestion}
                      onRemoveKept={handleRemoveKeptPlan}
                    />
                  )}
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
          onSelectGoal={(g) => requestSelectGoal(g)}
          onOpenAuth={(st) => setAuthModalStep(st)}
          onSignOut={() => void handleSignOut()}
          onOpenPaywall={(reason) =>
            openPaywall(
              reason ||
                'Unlock goal-based meal plans, unlimited scans, full Mama memory, and 90-day calendar history.'
            )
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
                src={
                  isRealVideoCoverUrl(shareMeal.poster)
                    ? shareMeal.poster
                    : MAMA_PLACEHOLDER_ASSET
                }
                alt={shareMeal.title}
                className={styles.shareThumb}
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith(MAMA_PLACEHOLDER_ASSET)) {
                    e.currentTarget.src = MAMA_PLACEHOLDER_ASSET;
                  }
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
              trackFunnelEvent('signup');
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
            requestSelectGoal(nextGoal, {
              extraExclude: rawMeals.slice(0, 6).map((m) => m.title),
            });
          }}
          onRequestProGoal={(proLabel) => {
            openPaywall(
              `${proLabel} meal plans are part of Mama Dish Pro. Daily Energy stays free forever.`
            );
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
            const allowedGoal = nextPrefs.isPro || !isProOnlyGoal(nextGoal) ? nextGoal : 'balanced';
            void loadFeed(allowedGoal, period, {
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
          onConsumedScan={(nextCount?: number) => {
            const curKey = todayKey();
            if (typeof nextCount === 'number' && Number.isFinite(nextCount)) {
              setServerScansUsed(nextCount);
              setDailyUsage((prev) => {
                const base =
                  prev.dateKey === curKey ? prev : { dateKey: curKey, chats: 0, scans: 0 };
                return { ...base, scans: Math.max(base.scans, nextCount) };
              });
              return;
            }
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

      {hydrated && cameraHomeOpen && (
        <CameraHomeScreen
          goal={goal}
          countryId={prefs.country}
          weeklyBudget={prefs.weeklyBudget}
          activeBudgetLocal={activeBudgetLocal}
          pantryItems={pantryItems}
          scansUsed={effectiveScansUsed}
          freeScanLimit={FREE_DAILY_SCANS}
          isPro={prefs.isPro}
          canDismissToFeed={hasEnteredFeedOnce}
          onDismissToFeed={() => {
            userOpenedCameraRef.current = false;
            setCameraHomeOpen(false);
          }}
          onScanCountChange={(nextCount) => {
            setServerScansUsed(nextCount);
            const curKey = todayKey();
            setDailyUsage((prev) => {
              const base =
                prev.dateKey === curKey ? prev : { dateKey: curKey, chats: 0, scans: 0 };
              return { ...base, scans: Math.max(base.scans, nextCount) };
            });
          }}
          onPantryConfirmed={(savedList) => {
            userOpenedCameraRef.current = false;
            setPantryItems(savedList);
            trackFunnelEvent('pantry_saved', { itemCount: savedList.length });
            setFeedMode('pantry');
            setActiveBudgetLocal(null);
            setPickedBudgetMeals([]);
            rollBudgetCapRef.current = undefined;
            setHasEnteredFeedOnce(true);
            setCameraHomeOpen(false);
            void loadFeed(goal, period, {
              modeOverride: 'pantry',
              pantryOverride: savedList,
              budgetLocalOverride: null,
              veilLabel: 'Finding meals from your pantry...',
              silentEcho: true,
            });
          }}
          onBudgetConfirmed={async (budgetLocal) => {
            const c = getCountryById(prefs.country);
            try {
              const nextWeeklyBudget = Math.max(budgetLocal, Math.round(budgetLocal * 5));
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
              trackFunnelEvent('budget_started');
              setFeedMode('budget');
              setActiveBudgetLocal(budgetLocal);
              setPickedBudgetMeals([]);
              rollBudgetCapRef.current = budgetLocal;
              userOpenedCameraRef.current = false;
              setHasEnteredFeedOnce(true);
              setCameraHomeOpen(false);
              await loadFeed(goal, period, {
                modeOverride: 'budget',
                budgetLocalOverride: budgetLocal,
                veilLabel: `Finding meals under ${c.currencySymbol}${budgetLocal.toLocaleString()}...`,
                silentEcho: true,
              });
              return true;
            } catch {
              return false;
            }
          }}
          onRequestSignup={() => setAuthModalStep('signup')}
          onRequestUpgrade={() =>
            openPaywall(
              `You've used your ${FREE_DAILY_SCANS} free scans. Upgrade for unlimited AI scans, full Mama memory, and goal plans.`
            )
          }
          onCountryChange={(nextId) => {
            const c = getCountryById(nextId);
            setCountryCustomized(true);
            const next = {
              ...prefs,
              country: c.id,
              currencyCode: c.currencyCode,
              currencySymbol: c.currencySymbol,
              weeklyBudget: c.defaultWeeklyBudget,
            };
            setPrefs(next);
            fetch('/api/sync/preferences', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                country: c.id,
                countryName: c.name,
                currencyCode: c.currencyCode,
                currencySymbol: c.currencySymbol,
                weeklyBudget: c.defaultWeeklyBudget,
                spentThisWeek: prefs.spentThisWeek ?? 0,
                cookingGear: prefs.cookingGear,
                timeLimitMinutes: prefs.timeLimitMinutes,
                cuisineAnchor: prefs.cuisineAnchor,
                dietaryRestrictions: prefs.dietaryRestrictions,
                bodyGoal: goal,
              }),
            }).catch(() => {});
          }}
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
          initialPlan={paywallPlan}
          reasonLabel={paywallReason || undefined}
          onClose={() => setPaywallReason(null)}
          onRequireAuth={() => setAuthModalStep('signup')}
          onCheckoutCompleted={() => {
            showToast('Payment received — activating Mama Pro...');
            const poll = (attempt: number) => {
              fetch('/api/sync/state', { cache: 'no-store' })
                .then((r) => (r.ok ? r.json() : null))
                .then((d: { actor?: { isPro?: boolean } } | null) => {
                  if (d?.actor?.isPro) {
                    setPrefs((prev) => ({ ...prev, isPro: true }));
                    setPaywallReason(null);
                    showToast('Welcome to Mama Dish Pro!');
                  } else if (attempt < 6) {
                    window.setTimeout(() => poll(attempt + 1), 1500);
                  }
                })
                .catch(() => {});
            };
            poll(0);
          }}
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

      {!feedLoading && loadingMore && safeIndex >= Math.max(0, meals.length - 1) && (
        <div className={styles.feedLoaderOverlay}>
          <MamaMascot size={24} pose="thinking" />
          <span>Finding another plate...</span>
        </div>
      )}

      {quantityEditorCtx && (
        <PantryQuantitySheet
          dishTitle={quantityEditorCtx.dishTitle}
          pantryItems={pantryItems}
          deductions={quantityEditorCtx.deductions}
          onClose={() => setQuantityEditorCtx(null)}
          onSaved={(updatedList) => {
            setPantryItems(updatedList);
            setQuantityEditorCtx(null);
            showToast('Pantry quantities saved');
          }}
        />
      )}

      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
