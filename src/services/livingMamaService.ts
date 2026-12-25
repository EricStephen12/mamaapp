import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { MamaPose } from '../components/common/MamaCharacter';
import {
  BodyGoal,
  BODY_GOAL_CONFIG,
  preferencesStore,
  UserKitchenPass,
} from './preferencesStore';
import { RolledMeal, getCurrentTimeOfDay } from './api/rollService';
import { pantryService } from './api/pantryService';
import { tokenStore } from './api/tokenStore';
import { apiClient } from './api/client';

export type EatingMode = 'home' | 'outside';

export interface MamaMemoryItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface LoggedPlateItem {
  id: string;
  dishName: string;
  verdictTag: string;
  goalDelta: number;
  source: EatingMode;
  timestamp: number;
  dateKey: string;
}

export interface PlannedMealItem {
  id: string;
  dateKey: string;
  mealId: string;
  title: string;
  mode: EatingMode;
  cookTimeMinutes: number;
  ingredients: { name: string; amount: string }[];
  addedAt: number;
}

export interface WeeklyScorecardSummary {
  score: number;
  activeDays: number;
  homeCount: number;
  outsideCount: number;
  topDish: string | null;
  shieldAvailable: boolean;
  shieldUsedDate: string | null;
}

export interface SmartOrderGuide {
  headline: string;
  orderAsk: string;
  pairingTip: string;
  goalBoost: string;
}

export interface MamaChatTurn {
  role: 'user' | 'mama';
  text: string;
  timestamp: number;
}

export type MamaCommandAction =
  | { type: 'SWIPE_NEXT' }
  | { type: 'SWIPE_PREV' }
  | { type: 'DROP_DISH'; dishTitle?: string }
  | { type: 'OPEN_RECIPE' }
  | { type: 'CLOSE_RECIPE' }
  | { type: 'START_COOKING' }
  | { type: 'NEXT_STEP' }
  | { type: 'SAVE_DISH' }
  | { type: 'STEER_FEED'; focusQuery: string; mode?: EatingMode }
  | { type: 'SET_GOAL'; goal: BodyGoal }
  | { type: 'SWITCH_MODE'; mode: EatingMode };

export interface MamaTurnLiveState {
  screen: 'feed' | 'recipe_sheet' | 'cooking_mode';
  eatingMode: EatingMode;
  activeMeal?: {
    title: string;
    cookTimeMinutes: number;
    ingredients: string[];
    stepsCount: number;
  } | null;
  currentCookStep?: {
    stepNumber: number;
    totalSteps: number;
    instruction: string;
  } | null;
  videoSecond?: number;
}

export interface MamaTurnResult {
  spokenReply: string;
  mood: MamaPose;
  actions: MamaCommandAction[];
  plateCheck?: {
    dishName: string;
    verdictTag: string;
    goalDelta: number;
    source: EatingMode;
  } | null;
  quickReplies?: string[];
  actionEcho?: string | null;
}

export interface OnboardingChecklistDraft {
  bodyGoal?: BodyGoal | null;
  dietaryRestrictions?: string[];
  staples?: string[];
  countryCode?: string | null;
}

export interface OnboardingTurnResult {
  spokenReply: string;
  mood: MamaPose;
  extracted: OnboardingChecklistDraft;
  quickChips: string[];
  isComplete: boolean;
}

export type VisionScanTarget = 'plate' | 'ingredients';

export interface VisionScanResult {
  isFood: boolean;
  scanTarget: VisionScanTarget;
  dishName: string;
  detectedItems: string[];
  goalFitScore: number;
  goalDelta: number;
  proteinEstimate: string;
  impactTag: string;
  quickFixTip: string;
  mamaVerdict: string;
  mood: MamaPose;
  nextMealFocus: string;
}

export const FREE_DAILY_SCAN_LIMIT = 2;
export const FREE_DAILY_CHAT_LIMIT = 5;

interface DailyUsageCounters {
  dateKey: string;
  scansUsed: number;
  chatsUsed: number;
}

interface PersistedMamaBrain {
  styleNote: string;
  memories: MamaMemoryItem[];
  todayPlates: LoggedPlateItem[];
  plateHistory: LoggedPlateItem[];
  plannedMeals: PlannedMealItem[];
  recentTurns: MamaChatTurn[];
  lingeredDishes: string[];
  fastSkippedDishes: string[];
  seenDishes: string[];
  preferredMuted: boolean;
  eatingMode: EatingMode;
  hasCompletedFeedTour: boolean;
  dailyUsage: DailyUsageCounters;
}

const DEFAULT_BRAIN: PersistedMamaBrain = {
  styleNote: '',
  memories: [],
  todayPlates: [],
  plateHistory: [],
  plannedMeals: [],
  recentTurns: [],
  lingeredDishes: [],
  fastSkippedDishes: [],
  seenDishes: [],
  preferredMuted: true,
  eatingMode: 'home',
  hasCompletedFeedTour: false,
  dailyUsage: { dateKey: '', scansUsed: 0, chatsUsed: 0 },
};

export function getDateKeyForOffset(daysOffset: number = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatDateKey(d);
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function getTodayKey(): string {
  return formatDateKey(new Date());
}

const HISTORY_RETENTION_DAYS = 90;
const HISTORY_MAX_ITEMS = 300;

function prunePlateHistory(items: LoggedPlateItem[]): LoggedPlateItem[] {
  const cutoff = Date.now() - HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  return items
    .filter((p) => p && p.dateKey && (p.timestamp || 0) >= cutoff)
    .slice(-HISTORY_MAX_ITEMS);
}

function mergePlatesById(a: LoggedPlateItem[], b: LoggedPlateItem[]): LoggedPlateItem[] {
  const map = new Map<string, LoggedPlateItem>();
  for (const item of [...a, ...b]) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }
  return prunePlateHistory(
    Array.from(map.values()).sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0))
  );
}

function getDateKeyPercent(dateKey: string): number {
  const plates = brainState.plateHistory.filter((p) => p.dateKey === dateKey);
  const sum = plates.reduce((acc, p) => acc + (Number(p.goalDelta) || 25), 0);
  return Math.max(0, Math.min(100, sum));
}

function getBrainStorageKey(): string {
  return `mama_living_brain_v1_${tokenStore.getActiveScope()}`;
}

let brainState: PersistedMamaBrain = { ...DEFAULT_BRAIN };
let hasHydratedScope: string | null = null;
let dedicatedEndpointUnavailable = false;
const listeners = new Set<(state: PersistedMamaBrain) => void>();

const SECURESTORE_CHUNK_SIZE = 1500;

async function readStorage(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }
    const metaRaw = await SecureStore.getItemAsync(`${key}__chunks`);
    if (metaRaw) {
      const count = parseInt(metaRaw, 10);
      if (Number.isFinite(count) && count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i++) {
          const chunk = await SecureStore.getItemAsync(`${key}__c${i}`);
          if (chunk === null) return null;
          parts.push(chunk);
        }
        return parts.join('');
      }
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStorage(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, value);
      }
      return;
    }
    const options =
      Platform.OS === 'ios'
        ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
        : undefined;

    if (value.length <= SECURESTORE_CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value, options);
      await SecureStore.deleteItemAsync(`${key}__chunks`).catch(() => {});
      return;
    }

    const totalChunks = Math.ceil(value.length / SECURESTORE_CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i++) {
      const slice = value.slice(i * SECURESTORE_CHUNK_SIZE, (i + 1) * SECURESTORE_CHUNK_SIZE);
      await SecureStore.setItemAsync(`${key}__c${i}`, slice, options);
    }
    await SecureStore.setItemAsync(`${key}__chunks`, String(totalChunks), options);
  } catch {
    // Best-effort persistence
  }
}

function notifyBrainListeners(): void {
  const today = getTodayKey();
  const prunedHistory = prunePlateHistory(brainState.plateHistory);
  brainState = {
    ...brainState,
    plateHistory: prunedHistory,
    todayPlates: prunedHistory.filter((p) => p.dateKey === today),
  };
  listeners.forEach((fn) => fn(brainState));
  writeStorage(getBrainStorageKey(), JSON.stringify(brainState)).catch(() => {});
}

function safeParseJson<T = any>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const VALID_POSES: MamaPose[] = [
  'welcoming',
  'thinking',
  'writing',
  'delighted',
  'cooking',
  'judging',
  'hungry',
  'shaking',
];

function sanitizePose(raw: unknown, fallback: MamaPose = 'welcoming'): MamaPose {
  if (typeof raw === 'string' && VALID_POSES.includes(raw as MamaPose)) {
    return raw as MamaPose;
  }
  return fallback;
}

function retrieveRelevantMemories(query: string, activeTitle?: string): string[] {
  const all = brainState.memories;
  if (all.length === 0) return [];
  const terms = `${query} ${activeTitle || ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scored = all.map((m, idx) => {
    const lower = m.text.toLowerCase();
    let score = idx * 0.15; // slight recency bias
    for (const term of terms) {
      if (lower.includes(term)) score += 3;
    }
    return { text: m.text, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 7)
    .map((s) => s.text);
}

async function runStructuredMamaModel(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 340
): Promise<any | null> {
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  if (!dedicatedEndpointUnavailable) {
    try {
      const res = await apiClient<any>('/api/mama/turn', {
        method: 'POST',
        skipAuth: true,
        timeoutMs: 11000,
        body: JSON.stringify({ systemPrompt, userPrompt, maxTokens }),
      });
      if (res && typeof res === 'object') {
        if (res.result && typeof res.result === 'object') return res.result;
        if (typeof res.spokenReply === 'string') return res;
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('404') || msg.toLowerCase().includes('route not found')) {
        dedicatedEndpointUnavailable = true;
      }
    }
  }

  // Seamless live fallback via already-deployed /api/ai/chat JSON endpoint
  const raw = await apiClient<any>('/api/ai/chat', {
    method: 'POST',
    skipAuth: true,
    timeoutMs: 12000,
    body: JSON.stringify({
      messages,
      jsonMode: true,
      temperature: 0.68,
      maxTokens,
      tier: 'fast',
    }),
  });

  const content = raw?.choices?.[0]?.message?.content;
  return typeof content === 'string' ? safeParseJson(content) : null;
}

/**
 * Instant, zero-latency human benefit badge + 1-line explanation for any dish
 * matched to the user's active Body / Glow Goal (zero calorie-spreadsheet clutter).
 */
export function getDishGoalBenefit(
  meal: Pick<RolledMeal, 'title' | 'ingredients' | 'cookTimeMinutes' | 'mamaTip'>,
  goal: BodyGoal,
  mode: EatingMode = 'home'
): { badge: string; headline: string } {
  const text = `${meal.title} ${(meal.ingredients || []).map((i) => i.name).join(' ')}`.toLowerCase();
  const hasHighProtein = /egg|chicken|fish|tuna|sardine|salmon|beef|turkey|beans|tofu|shrimp|meat/.test(text);
  const hasGreensOrFresh = /spinach|greens|ugu|tomato|avocado|vegetable|broccoli|pepper|cucumber|cabbage/.test(text);
  const hasSlowCarbs = /yam|plantain|dodo|sweet potato|oats|rice|beans|potato/.test(text);
  const prefix = mode === 'outside' ? 'Smart Outside Pick · ' : '';

  switch (goal) {
    case 'muscle_gym':
      return {
        badge: `${prefix}Gym Muscle`,
        headline: hasHighProtein
          ? 'High recovery protein to repair and build lean muscle'
          : 'Clean post-workout energy fuel without heavy crash',
      };
    case 'curves_glutes':
      return {
        badge: `${prefix}Curves & Hips`,
        headline:
          hasHighProtein && hasSlowCarbs
            ? 'Protein + slow carbs that feed glutes and natural curves'
            : 'Steady body-shaping fuel without empty junk calories',
      };
    case 'reduce_weight':
      return {
        badge: `${prefix}Slim & Debloat`,
        headline: hasGreensOrFresh
          ? 'Light on oil, easy on your stomach, keeps you full and lean'
          : 'Portion-clean fuel that satisfies hunger without bloating',
      };
    case 'clear_skin':
      return {
        badge: `${prefix}Clear Skin`,
        headline: hasGreensOrFresh
          ? 'Skin-calming whole ingredients low in breakout triggers'
          : 'Clean low-grease meal that keeps your skin calm and hydrated',
      };
    case 'add_weight':
      return {
        badge: `${prefix}Clean Bulk`,
        headline: hasSlowCarbs
          ? 'Dense, nourishing calories to help you fill out strong'
          : 'Hearty everyday fuel to keep your daily intake climbing',
      };
    case 'balanced':
    default:
      return {
        badge: `${prefix}Clean Energy`,
        headline: 'Steady all-day energy with zero mid-afternoon slump',
      };
  }
}

/**
 * Computes a dish-specific, non-repetitive X-ray nutrition/body signal from actual ingredients
 * so every slide in the video stream shows concrete intelligence (never generic boilerplate).
 */
export function getDishSpecificSignal(
  meal: Pick<RolledMeal, 'title' | 'ingredients' | 'cookTimeMinutes'>,
  goal: BodyGoal,
  mode: EatingMode = 'home'
): { metricPill: string; focusPill: string } {
  const ingList = (meal.ingredients || []).map((i) => i.name.toLowerCase());
  const text = `${meal.title.toLowerCase()} ${ingList.join(' ')}`;

  // Realistic ingredient-driven protein estimate
  let estProtein = 14;
  if (/chicken|turkey|steak|sirloin|beef|suya/.test(text)) estProtein += 22;
  else if (/salmon|fish|croaker|catfish|mackerel|tuna|sardine|shrimp/.test(text)) estProtein += 20;
  if (/egg/.test(text)) estProtein += 12;
  if (/bean|lentil|edamame|tofu|peanut/.test(text)) estProtein += 9;
  if (/cheese|yogurt|milk/.test(text)) estProtein += 5;
  estProtein = Math.min(46, estProtein);

  const isLowGrease =
    /soup|broth|grilled|boiled|steamed|roasted|poached|oats|salad/.test(text) &&
    !/deep-fried|indomie/.test(text);
  const hasSlowCarb = /plantain|dodo|yam|sweet potato|oats|beans|rice|potato/.test(text);
  const hasSkinFoods = /salmon|fish|avocado|tomato|spinach|greens|ugu|sweet potato|cucumber|egg/.test(text);

  switch (goal) {
    case 'muscle_gym':
      return {
        metricPill: `~${estProtein}g Protein`,
        focusPill:
          estProtein >= 28
            ? 'Heavy Muscle Repair'
            : hasSlowCarb
            ? 'Post-Gym Glycogen + Fuel'
            : 'Lean Recovery Plate',
      };
    case 'curves_glutes':
      return {
        metricPill: `~${estProtein}g Protein`,
        focusPill:
          hasSlowCarb && estProtein >= 22
            ? 'Glutes & Curves Builder'
            : hasSlowCarb
            ? 'Slow-Burn Curve Carbs'
            : 'Tone & Shape Fuel',
      };
    case 'reduce_weight':
      return {
        metricPill: isLowGrease ? 'Low-Oil · Light' : `~${estProtein}g Filling Protein`,
        focusPill: /soup|broth/.test(text)
          ? 'Fast Stomach Debloat'
          : 'High-Satiety · Lean Cut',
      };
    case 'clear_skin':
      return {
        metricPill: isLowGrease ? 'Low-Grease · Skin Safe' : 'Clean Home Oil',
        focusPill: hasSkinFoods
          ? 'Collagen & Glow Nutrients'
          : 'Low-Sugar · Anti-Breakout',
      };
    case 'add_weight':
      return {
        metricPill: hasSlowCarb ? 'Calorie-Dense Fuel' : `~${estProtein}g Protein`,
        focusPill: 'Clean Mass & Fullness',
      };
    case 'balanced':
    default:
      return {
        metricPill: mode === 'outside' ? 'Smart Outside Order' : `~${estProtein}g Protein`,
        focusPill: isLowGrease ? 'Clean Steady Stamina' : 'Zero-Crash Fuel',
      };
  }
}

export function getSmartOrderGuide(
  meal: Pick<RolledMeal, 'title' | 'ingredients' | 'cookTimeMinutes'>,
  goal: BodyGoal
): SmartOrderGuide {
  const text = `${meal.title} ${(meal.ingredients || []).map((i) => i.name).join(' ')}`.toLowerCase();
  const hasChickenOrMeat = /chicken|turkey|beef|steak|suya|meat/.test(text);
  const hasFish = /fish|salmon|croaker|catfish|tuna|shrimp|prawns/.test(text);
  const proteinWord = hasFish
    ? 'grilled or peppered fish'
    : hasChickenOrMeat
    ? 'grilled or roasted protein'
    : 'an extra egg or grilled protein side';

  switch (goal) {
    case 'muscle_gym':
      return {
        headline: 'Ordering delivery or eating out? Lock in maximum muscle recovery:',
        orderAsk: `Ask for double ${proteinWord} and sauces lightly dressed so protein stays high.`,
        pairingTip: 'Pair with rice, yam, or plantain + water for clean post-workout glycogen.',
        goalBoost: '+34% toward Gym Muscle · zero kitchen cleanup',
      };
    case 'curves_glutes':
      return {
        headline: 'Ordering out tonight? Keep your curves & glute fuel clean:',
        orderAsk: `Order ${proteinWord} with a full slow-carb side (rice, plantain, sweet potato, or beans).`,
        pairingTip: 'Skip empty sugary drinks so every calorie goes toward real shape and recovery.',
        goalBoost: '+34% toward Curves & Hips · delivery friendly',
      };
    case 'reduce_weight':
      return {
        headline: 'Ordering this out? Easy tweaks to stay lean & debloated:',
        orderAsk: `Ask for ${proteinWord} with sauce or heavy oil on the side, plus extra greens or slaw.`,
        pairingTip: 'Drink cold water first and save half the heavy starch if the portion is huge.',
        goalBoost: '+34% toward Slim & Debloat · zero guilt',
      };
    case 'clear_skin':
      return {
        headline: 'Ordering delivery? Keep it glow-friendly and low-grease:',
        orderAsk: `Choose ${proteinWord} (not deep-fried) and ask for light oil + fresh veggies or avocado.`,
        pairingTip: 'Swap sugary soda for water or unsweetened tea to avoid sugar breakout spikes.',
        goalBoost: '+34% toward Clear Skin · skin-calm order',
      };
    case 'add_weight':
      return {
        headline: 'Ordering out? Easy way to stack clean, dense calories:',
        orderAsk: `Add ${proteinWord} plus an extra carb or avocado side to push calories cleanly.`,
        pairingTip: 'Eat the protein and carbs steadily without filling up on fizzy drinks first.',
        goalBoost: '+34% toward Clean Bulk · hearty full portion',
      };
    case 'balanced':
    default:
      return {
        headline: 'Ordering delivery or grabbing this outside? Order smart in 5 seconds:',
        orderAsk: `Go for ${proteinWord} with balanced greens and carbs so you don't crash later.`,
        pairingTip: 'Add water on the side and snap your plate when it arrives to log your streak.',
        goalBoost: '+34% toward Clean Energy · cook or order, both count',
      };
  }
}

export const livingMamaService = {
  async init(): Promise<void> {
    const scope = tokenStore.getActiveScope();
    if (hasHydratedScope === scope) return;
    hasHydratedScope = scope;
    const raw = await readStorage(getBrainStorageKey());
    if (raw) {
      const parsed = safeParseJson<Partial<PersistedMamaBrain>>(raw);
      if (parsed) {
        const today = getTodayKey();
        const legacyToday = Array.isArray(parsed.todayPlates) ? parsed.todayPlates : [];
        const savedHistory = Array.isArray(parsed.plateHistory) ? parsed.plateHistory : [];
        const mergedHistory = mergePlatesById(savedHistory, legacyToday);
        const cutoffDate = getDateKeyForOffset(-14);
        const loadedPlans = Array.isArray(parsed.plannedMeals)
          ? parsed.plannedMeals
              .filter((pm) => pm && pm.title && pm.dateKey && pm.dateKey >= cutoffDate)
              .slice(-40)
          : [];
        brainState = {
          ...DEFAULT_BRAIN,
          ...parsed,
          memories: Array.isArray(parsed.memories) ? parsed.memories.slice(-40) : [],
          plateHistory: mergedHistory,
          todayPlates: mergedHistory.filter((p) => p.dateKey === today),
          plannedMeals: loadedPlans,
          recentTurns: Array.isArray(parsed.recentTurns) ? parsed.recentTurns.slice(-12) : [],
          seenDishes: Array.isArray(parsed.seenDishes) ? parsed.seenDishes.slice(-36) : [],
          preferredMuted: typeof parsed.preferredMuted === 'boolean' ? parsed.preferredMuted : true,
        };
      }
    }
    listeners.forEach((fn) => fn(brainState));
  },

  getState(): PersistedMamaBrain {
    const today = getTodayKey();
    if (brainState.todayPlates.some((p) => p.dateKey !== today)) {
      brainState = {
        ...brainState,
        todayPlates: brainState.plateHistory.filter((p) => p.dateKey === today),
      };
    }
    return brainState;
  },

  getDailyUsage(): DailyUsageCounters {
    const today = getTodayKey();
    if (!brainState.dailyUsage || brainState.dailyUsage.dateKey !== today) {
      return { dateKey: today, scansUsed: 0, chatsUsed: 0 };
    }
    return brainState.dailyUsage;
  },

  getRemainingFreeScans(): number {
    if (preferencesStore.isMamaPlus()) return Infinity;
    return Math.max(0, FREE_DAILY_SCAN_LIMIT - this.getDailyUsage().scansUsed);
  },

  canUseScan(): boolean {
    return this.getRemainingFreeScans() > 0;
  },

  recordScanUsed(): void {
    const usage = this.getDailyUsage();
    brainState = {
      ...brainState,
      dailyUsage: { ...usage, scansUsed: usage.scansUsed + 1 },
    };
    notifyBrainListeners();
  },

  getRemainingFreeChats(): number {
    if (preferencesStore.isMamaPlus()) return Infinity;
    return Math.max(0, FREE_DAILY_CHAT_LIMIT - this.getDailyUsage().chatsUsed);
  },

  canUseChat(): boolean {
    return this.getRemainingFreeChats() > 0;
  },

  recordChatUsed(): void {
    const usage = this.getDailyUsage();
    brainState = {
      ...brainState,
      dailyUsage: { ...usage, chatsUsed: usage.chatsUsed + 1 },
    };
    notifyBrainListeners();
  },

  subscribe(listener: (state: PersistedMamaBrain) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getTodayGoalProgress(): { percent: number; platesCount: number; lastVerdict?: string } {
    const today = getTodayKey();
    const plates = brainState.plateHistory.filter((p) => p.dateKey === today);
    const rawSum = plates.reduce((acc, p) => acc + (Number(p.goalDelta) || 25), 0);
    const percent = Math.max(0, Math.min(100, rawSum));
    return {
      percent,
      platesCount: plates.length,
      lastVerdict: plates[plates.length - 1]?.verdictTag,
    };
  },

  getTodayPlates(): LoggedPlateItem[] {
    const today = getTodayKey();
    return brainState.plateHistory
      .filter((p) => p.dateKey === today)
      .slice()
      .reverse();
  },

  getPlatesForDate(dateKey: string): LoggedPlateItem[] {
    return brainState.plateHistory
      .filter((p) => p.dateKey === dateKey)
      .slice()
      .reverse();
  },

  getWeeklyStrip(): { dateKey: string; dayLetter: string; percent: number; count: number; isToday: boolean }[] {
    const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const today = new Date();
    const out: { dateKey: string; dayLetter: string; percent: number; count: number; isToday: boolean }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = formatDateKey(d);
      const dayPlates = brainState.plateHistory.filter((p) => p.dateKey === key);
      out.push({
        dateKey: key,
        dayLetter: letters[d.getDay()],
        percent: getDateKeyPercent(key),
        count: dayPlates.length,
        isToday: i === 0,
      });
    }
    return out;
  },

  /**
   * Streak calculation with Duolingo-style Weekly Streak Shield (1 automatic grace day every 7 days)
   * so missing a single hectic day never resets a loyal user's progress to 0.
   */
  getStreakStatus(): {
    streak: number;
    shieldAvailable: boolean;
    shieldUsedDate: string | null;
  } {
    const loggedDates = new Set(brainState.plateHistory.map((p) => p.dateKey));
    if (loggedDates.size === 0) {
      return { streak: 0, shieldAvailable: true, shieldUsedDate: null };
    }
    const cursor = new Date();
    const today = formatDateKey(cursor);
    const sevenDaysAgo = getDateKeyForOffset(-7);
    let shieldUsedDate: string | null = null;

    if (!loggedDates.has(today)) {
      cursor.setDate(cursor.getDate() - 1);
      const yKey = formatDateKey(cursor);
      if (!loggedDates.has(yKey)) {
        // Check if day-before-yesterday was logged -> Weekly Streak Shield bridges yesterday!
        const twoAgo = new Date(cursor);
        twoAgo.setDate(twoAgo.getDate() - 1);
        const twoAgoKey = formatDateKey(twoAgo);
        if (loggedDates.has(twoAgoKey) && yKey >= sevenDaysAgo) {
          shieldUsedDate = yKey;
          cursor.setDate(cursor.getDate() - 1);
        } else {
          return { streak: 0, shieldAvailable: true, shieldUsedDate: null };
        }
      }
    }

    let streak = 0;
    while (true) {
      const k = formatDateKey(cursor);
      if (loggedDates.has(k)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
        continue;
      }
      // Allow 1 weekly Streak Shield bridge across a single missed day in the past 7 days
      if (!shieldUsedDate && k >= sevenDaysAgo) {
        const prevDay = new Date(cursor);
        prevDay.setDate(prevDay.getDate() - 1);
        if (loggedDates.has(formatDateKey(prevDay))) {
          shieldUsedDate = k;
          cursor.setDate(cursor.getDate() - 1);
          continue;
        }
      }
      break;
    }

    return {
      streak,
      shieldAvailable: shieldUsedDate === null,
      shieldUsedDate,
    };
  },

  getPlanStreak(): number {
    return this.getStreakStatus().streak;
  },

  getWeeklyScorecard(): WeeklyScorecardSummary {
    const status = this.getStreakStatus();
    const startKey = getDateKeyForOffset(-6);
    const weekPlates = brainState.plateHistory.filter((p) => p.dateKey >= startKey);
    const activeDaySet = new Set(weekPlates.map((p) => p.dateKey));
    let homeCount = 0;
    let outsideCount = 0;
    const dishCounts = new Map<string, number>();

    for (const p of weekPlates) {
      if (p.source === 'outside') outsideCount += 1;
      else homeCount += 1;
      dishCounts.set(p.dishName, (dishCounts.get(p.dishName) || 0) + 1);
    }

    let topDish: string | null = null;
    let topCount = 0;
    dishCounts.forEach((cnt, name) => {
      if (cnt > topCount) {
        topCount = cnt;
        topDish = name;
      }
    });

    let sumDailyPct = 0;
    activeDaySet.forEach((dk) => {
      sumDailyPct += getDateKeyPercent(dk);
    });
    const avgActivePct = activeDaySet.size > 0 ? sumDailyPct / activeDaySet.size : 0;
    const consistencyPts = Math.min(55, activeDaySet.size * 10);
    const qualityPts = Math.round((avgActivePct / 100) * 45);
    const score =
      weekPlates.length === 0 ? 0 : Math.min(100, Math.max(24, consistencyPts + qualityPts));

    return {
      score,
      activeDays: activeDaySet.size,
      homeCount,
      outsideCount,
      topDish,
      shieldAvailable: status.shieldAvailable,
      shieldUsedDate: status.shieldUsedDate,
    };
  },

  getPlannedMealsForDate(dateKey: string): PlannedMealItem[] {
    return (brainState.plannedMeals || []).filter((m) => m.dateKey === dateKey);
  },

  getUpcomingPlannedMeals(): PlannedMealItem[] {
    const today = getTodayKey();
    return (brainState.plannedMeals || [])
      .filter((m) => m.dateKey >= today)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.addedAt - b.addedAt);
  },

  planMealForDate(
    meal: {
      id?: string;
      title: string;
      cookTimeMinutes?: number;
      ingredients?: { name: string; amount: string }[];
    },
    dateKey: string,
    mode: EatingMode = 'home'
  ): PlannedMealItem {
    const existingList = brainState.plannedMeals || [];
    const dup = existingList.find(
      (p) => p.dateKey === dateKey && p.title.toLowerCase() === meal.title.toLowerCase()
    );
    if (dup) {
      const updated: PlannedMealItem = { ...dup, mode };
      brainState = {
        ...brainState,
        plannedMeals: existingList.map((p) => (p.id === dup.id ? updated : p)),
      };
      notifyBrainListeners();
      return updated;
    }

    const entry: PlannedMealItem = {
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateKey,
      mealId: meal.id || `meal-${Date.now()}`,
      title: meal.title,
      mode,
      cookTimeMinutes: meal.cookTimeMinutes || 15,
      ingredients: Array.isArray(meal.ingredients) ? meal.ingredients : [],
      addedAt: Date.now(),
    };

    brainState = {
      ...brainState,
      plannedMeals: [...existingList, entry].slice(-40),
    };
    notifyBrainListeners();
    return entry;
  },

  togglePlannedMealMode(planId: string): PlannedMealItem | null {
    const list = brainState.plannedMeals || [];
    const target = list.find((p) => p.id === planId);
    if (!target) return null;
    const updated: PlannedMealItem = {
      ...target,
      mode: target.mode === 'outside' ? 'home' : 'outside',
    };
    brainState = {
      ...brainState,
      plannedMeals: list.map((p) => (p.id === planId ? updated : p)),
    };
    notifyBrainListeners();
    return updated;
  },

  removePlannedMeal(planId: string): void {
    const list = brainState.plannedMeals || [];
    const next = list.filter((p) => p.id !== planId);
    if (next.length === list.length) return;
    brainState = {
      ...brainState,
      plannedMeals: next,
    };
    notifyBrainListeners();
  },

  completePlannedMeal(planId: string, verdictTag: string): LoggedPlateItem | null {
    const list = brainState.plannedMeals || [];
    const target = list.find((p) => p.id === planId);
    if (!target) return null;
    brainState = {
      ...brainState,
      plannedMeals: list.filter((p) => p.id !== planId),
    };
    return this.logPlateCheck({
      dishName: target.title,
      verdictTag: target.mode === 'outside' ? `Smart Order · ${verdictTag}` : verdictTag,
      goalDelta: 34,
      source: target.mode,
    });
  },

  getCalendarMonthSummary(year: number, monthIndex: number): Record<string, { percent: number; count: number }> {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
    const map: Record<string, { percent: number; count: number }> = {};
    for (const plate of brainState.plateHistory) {
      if (!plate.dateKey.startsWith(prefix)) continue;
      if (!map[plate.dateKey]) {
        map[plate.dateKey] = { percent: 0, count: 0 };
      }
      map[plate.dateKey].count += 1;
      map[plate.dateKey].percent = Math.min(
        100,
        map[plate.dateKey].percent + (Number(plate.goalDelta) || 25)
      );
    }
    return map;
  },

  removeLoggedPlate(plateId: string): void {
    const nextHistory = brainState.plateHistory.filter((p) => p.id !== plateId);
    if (nextHistory.length === brainState.plateHistory.length) return;
    const today = getTodayKey();
    brainState = {
      ...brainState,
      plateHistory: nextHistory,
      todayPlates: nextHistory.filter((p) => p.dateKey === today),
    };
    notifyBrainListeners();
  },

  getPreferredMuted(): boolean {
    return brainState.preferredMuted;
  },

  setPreferredMuted(muted: boolean): void {
    if (brainState.preferredMuted === muted) return;
    brainState = { ...brainState, preferredMuted: muted };
    writeStorage(getBrainStorageKey(), JSON.stringify(brainState)).catch(() => {});
  },

  hasCompletedFeedTour(): boolean {
    return Boolean(brainState.hasCompletedFeedTour);
  },

  setFeedTourCompleted(completed: boolean): void {
    if (brainState.hasCompletedFeedTour === completed) return;
    brainState = { ...brainState, hasCompletedFeedTour: completed };
    notifyBrainListeners();
  },

  recordSeenDish(dishTitle: string): void {
    const key = (dishTitle || '').trim().toLowerCase();
    if (!key) return;
    const deduped = brainState.seenDishes.filter((d) => d !== key);
    brainState = {
      ...brainState,
      seenDishes: [...deduped, key].slice(-36),
    };
    writeStorage(getBrainStorageKey(), JSON.stringify(brainState)).catch(() => {});
  },

  /**
   * Moves unseen dishes to the front and gently rotates already-seen dishes to the back
   * so reopening the app always starts on something fresh instead of the exact same slide 0.
   */
  rotateMealsForFreshLaunch<T extends { title: string }>(meals: T[]): T[] {
    if (meals.length <= 1) return meals;
    const seenList = brainState.seenDishes;
    const seenRank = new Map<string, number>();
    seenList.forEach((title, idx) => seenRank.set(title, idx + 1));

    const unseen = meals.filter((m) => !seenRank.has(m.title.toLowerCase()));
    const seen = meals
      .filter((m) => seenRank.has(m.title.toLowerCase()))
      .sort((a, b) => (seenRank.get(a.title.toLowerCase()) || 0) - (seenRank.get(b.title.toLowerCase()) || 0));

    // Add a subtle per-launch offset inside unseen when there are several fresh options
    if (unseen.length > 1) {
      const shift = Math.floor(Math.random() * unseen.length);
      const rotatedUnseen = [...unseen.slice(shift), ...unseen.slice(0, shift)];
      return [...rotatedUnseen, ...seen];
    }

    // If every meal was already seen, put the least-recently seen dish first
    if (unseen.length === 0 && seen.length > 1) {
      return seen;
    }

    return [...unseen, ...seen];
  },

  /**
   * TikTok-style local feed ranker using dwell/linger, saves, fast-skips, and a 70/30
   * exploit/explore blend so every session feels more personal without repeating stale clips.
   */
  rankMealsForUser<T extends { title: string; ingredients?: { name: string }[] }>(
    meals: T[],
    savedTitlesLower: string[] = []
  ): T[] {
    if (meals.length <= 2) return meals;
    const savedSet = new Set(savedTitlesLower.map((t) => t.toLowerCase()));
    const lingeredSet = new Set(brainState.lingeredDishes.map((t) => t.toLowerCase()));
    const skippedSet = new Set(brainState.fastSkippedDishes.map((t) => t.toLowerCase()));
    const seenRank = new Map<string, number>();
    brainState.seenDishes.forEach((t, idx) => seenRank.set(t, idx + 1));

    // Extract liked & disliked ingredient keywords from behavior
    const tokenize = (s: string) =>
      s
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !['with', 'grilled', 'boiled', 'bowl', 'plate', 'clean', 'fresh'].includes(w));

    const positiveWords = new Set<string>();
    const negativeWords = new Set<string>();
    brainState.lingeredDishes.forEach((t) => tokenize(t).forEach((w) => positiveWords.add(w)));
    savedTitlesLower.forEach((t) => tokenize(t).forEach((w) => positiveWords.add(w)));
    brainState.fastSkippedDishes.forEach((t) => tokenize(t).forEach((w) => negativeWords.add(w)));

    const scored = meals.map((m) => {
      const lower = m.title.toLowerCase();
      let score = 0;
      if (!seenRank.has(lower)) score += 6; // always favor unseen dishes
      else score -= (seenRank.get(lower) || 0) * 0.25;
      if (lingeredSet.has(lower)) score += 2;
      if (savedSet.has(lower)) score += 3;
      if (skippedSet.has(lower)) score -= 8;

      const words = tokenize(`${m.title} ${(m.ingredients || []).map((i) => i.name).join(' ')}`);
      words.forEach((w) => {
        if (positiveWords.has(w)) score += 1.5;
        if (negativeWords.has(w)) score -= 1.2;
      });
      return { meal: m, score, unseen: !seenRank.has(lower) };
    });

    const sorted = [...scored].sort((a, b) => b.score - a.score);
    const topMatches = sorted.filter((_, idx) => idx % 3 !== 2).map((x) => x.meal);
    const explorePool = sorted
      .filter((x, idx) => idx % 3 === 2 || x.unseen)
      .map((x) => x.meal);

    const out: T[] = [];
    const used = new Set<string>();
    let ti = 0;
    let ei = 0;
    while (out.length < meals.length) {
      const pickExplore = out.length % 3 === 2;
      const source = pickExplore ? explorePool : topMatches;
      let cursor = pickExplore ? ei : ti;
      while (cursor < source.length && used.has(source[cursor].title.toLowerCase())) {
        cursor += 1;
      }
      if (pickExplore) ei = cursor;
      else ti = cursor;

      if (cursor < source.length) {
        const picked = source[cursor];
        used.add(picked.title.toLowerCase());
        out.push(picked);
        if (pickExplore) ei += 1;
        else ti += 1;
      } else {
        const fallback = sorted.find((x) => !used.has(x.meal.title.toLowerCase()));
        if (!fallback) break;
        used.add(fallback.meal.title.toLowerCase());
        out.push(fallback.meal);
      }
    }
    return out;
  },

  setEatingMode(mode: EatingMode): void {
    if (brainState.eatingMode === mode) return;
    brainState = { ...brainState, eatingMode: mode };
    notifyBrainListeners();
  },

  addMemory(fact: string): void {
    const cleaned = (fact || '').trim();
    if (cleaned.length < 4) return;
    const exists = brainState.memories.some(
      (m) => m.text.toLowerCase() === cleaned.toLowerCase()
    );
    if (exists) return;
    brainState = {
      ...brainState,
      memories: [
        ...brainState.memories.slice(-39),
        { id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: cleaned, createdAt: Date.now() },
      ],
    };
    notifyBrainListeners();
  },

  updateStyleNote(note: string): void {
    const cleaned = (note || '').trim();
    if (cleaned.length < 4) return;
    brainState = { ...brainState, styleNote: cleaned.slice(0, 220) };
    notifyBrainListeners();
  },

  recordSwipeBehavior(dishTitle: string, dwellMs: number): void {
    if (!dishTitle) return;
    if (dwellMs < 1600) {
      const nextSkipped = [
        ...brainState.fastSkippedDishes.filter((t) => t !== dishTitle),
        dishTitle,
      ].slice(-10);
      brainState = { ...brainState, fastSkippedDishes: nextSkipped };
    } else if (dwellMs >= 6500) {
      const nextLingered = [
        ...brainState.lingeredDishes.filter((t) => t !== dishTitle),
        dishTitle,
      ].slice(-10);
      brainState = { ...brainState, lingeredDishes: nextLingered };
    }
  },

  logPlateCheck(item: {
    dishName: string;
    verdictTag: string;
    goalDelta: number;
    source: EatingMode;
  }): LoggedPlateItem {
    const entry: LoggedPlateItem = {
      id: `plate-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      dishName: item.dishName,
      verdictTag: item.verdictTag,
      goalDelta: Math.max(5, Math.min(45, Math.round(item.goalDelta || 28))),
      source: item.source,
      timestamp: Date.now(),
      dateKey: getTodayKey(),
    };
    const nextHistory = prunePlateHistory([...brainState.plateHistory, entry]);
    brainState = {
      ...brainState,
      plateHistory: nextHistory,
      todayPlates: nextHistory.filter((p) => p.dateKey === entry.dateKey),
    };
    this.addMemory(
      `Ate ${entry.dishName} (${entry.source === 'outside' ? 'bought out' : 'at home'}) — ${entry.verdictTag}`
    );
    notifyBrainListeners();
    return entry;
  },

  /**
   * Generates a brief, unscripted opening line when Mama checks in on the user
   * based on real time of day, today's plates, goal, and what's currently on screen.
   */
  getAmbientOpeningLine(pass: UserKitchenPass, activeDishTitle?: string): {
    text: string;
    mood: MamaPose;
  } {
    const progress = this.getTodayGoalProgress();
    const goalCfg = BODY_GOAL_CONFIG[pass.bodyGoal] || BODY_GOAL_CONFIG.balanced;
    const period = getCurrentTimeOfDay();

    if (progress.platesCount > 0 && progress.percent < 75) {
      return {
        text: activeDishTitle
          ? `You're ${progress.percent}% toward today's ${goalCfg.shortLabel.toLowerCase()} target — ${activeDishTitle} closes the gap.`
          : `You're ${progress.percent}% fueled for ${goalCfg.shortLabel.toLowerCase()} today. Tap me if you're eating out or switching it up.`,
        mood: 'welcoming',
      };
    }

    if (period === 'late_night') {
      return {
        text: `Late night hunger? Keep it light for your ${goalCfg.shortLabel.toLowerCase()} — or tell me what's around.`,
        mood: 'thinking',
      };
    }

    return {
      text: activeDishTitle
        ? `Picked ${activeDishTitle} for your ${goalCfg.shortLabel.toLowerCase()}. Swipe or tap me to steer.`
        : `Tell me what you're craving, eating outside, or holding in your kitchen.`,
      mood: 'welcoming',
    };
  },

  /**
   * Core Living Mama Turn:
   * Rebuilds her prompt every turn from Character Card + Style Note + Relevant Memories +
   * Today's Eaten Plates + Live Screen State + Recent Chat, returning spoken reply + command bus actions.
   */
  async sendTurn(
    userMessage: string,
    liveState: MamaTurnLiveState
  ): Promise<MamaTurnResult> {
    await this.init();
    const trimmed = userMessage.trim();
    const pass = preferencesStore.getKitchenPass();
    const goalCfg = BODY_GOAL_CONFIG[pass.bodyGoal] || BODY_GOAL_CONFIG.balanced;
    const pantry = pantryService.getCachedPantry().map((i) => i.name);
    const relevantMemories = retrieveRelevantMemories(trimmed, liveState.activeMeal?.title);
    const progress = this.getTodayGoalProgress();

    const userTurn: MamaChatTurn = {
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };

    const recentHistoryText = [...brainState.recentTurns.slice(-6), userTurn]
      .map((t) => `${t.role === 'user' ? 'User' : 'Mama'}: ${t.text}`)
      .join('\n');

    const systemPrompt = `You are Mama — a living friend and personal food coach inside the Mama app.
CHARACTER CARD:
- You are a real character with warmth, wit, and backbone — NOT a corporate chatbot, NOT ChatGPT.
- Food, body transformation, gym recovery, curves, debloating, clear glowing skin, and real everyday eating (both cooking at home AND buying food outside/events) are your whole world.
- Never lecture, never dump calorie spreadsheets, never use emojis in spokenReply, and keep spokenReply under 24 words (1 to 2 punchy sentences).
- MIRROR THE USER'S VOICE: ${
      brainState.styleNote
        ? `User talks like this: "${brainState.styleNote}". Match their slang, rhythm, sentence length, and humour naturally without overdoing it.`
        : 'Pay close attention to the user slang, tone, and sentence length (e.g. Naija pidgin, Gen-Z casual, direct gym bro, chill) and mirror it naturally.'
    }

LIVE USER CONTEXT:
- Country: ${pass.countryName} (${pass.currencyCode})
- Active Goal: ${goalCfg.label} (${goalCfg.emphasis})
- Dietary Rules: ${(pass.dietaryRestrictions || ['none']).join(', ')}
- Disliked Dishes: ${(pass.neverShowDishes || []).slice(-8).join(', ') || 'none'}
- Known Home Staples: ${pantry.slice(0, 10).join(', ') || 'not specified'}
- Today's Goal Progress: ${progress.percent}% (${
      brainState.todayPlates.map((p) => `${p.dishName} [${p.verdictTag}]`).join(', ') || 'nothing logged yet today'
    })
- Relevant Memories: ${relevantMemories.join(' | ') || 'none yet'}
- Fast-Skipped Recently: ${brainState.fastSkippedDishes.slice(-4).join(', ') || 'none'}

LIVE APP SCREEN RIGHT NOW:
- Screen: ${liveState.screen} (Mode: ${liveState.eatingMode === 'outside' ? 'Buying Food Outside' : 'Eating/Cooking at Home'})
- Active Dish on Screen: ${
      liveState.activeMeal
        ? `${liveState.activeMeal.title} (${liveState.activeMeal.cookTimeMinutes} min, ingredients: ${liveState.activeMeal.ingredients.join(', ')})`
        : 'none'
    }
${
  liveState.currentCookStep
    ? `- Active Cooking Step: Step ${liveState.currentCookStep.stepNumber} of ${liveState.currentCookStep.totalSteps}: "${liveState.currentCookStep.instruction}"`
    : ''
}

HOW YOUR HANDS CONTROL THE APP (Include matching actions in "actions" array whenever user intent asks for it):
- User wants next/another dish -> {"type":"SWIPE_NEXT"}
- User wants previous dish -> {"type":"SWIPE_PREV"}
- User dislikes/hates active dish ("drop this", "hate okra", "never show this") -> {"type":"DROP_DISH"}
- User wants recipe/ingredients/how to make active dish -> {"type":"OPEN_RECIPE"}
- User wants step-by-step cooking mode -> {"type":"START_COOKING"}
- User asks for next cooking step -> {"type":"NEXT_STEP"}
- User wants to bookmark/save active dish -> {"type":"SAVE_DISH"}
- User asks for specific food, ingredients, mood, faster food, or eating outside (e.g. "only got eggs and bread", "post-gym protein", "I'm outside buying food", "something for clear skin") -> {"type":"STEER_FEED","focusQuery":"short 2-5 word food target","mode":"home" or "outside"}
- User switches goal (muscle_gym, curves_glutes, reduce_weight, clear_skin, add_weight, balanced) -> {"type":"SET_GOAL","goal":"..."}

PLATE CHECK RULE:
- If the user tells you what they JUST ATE or ARE ABOUT TO EAT/BUY (e.g. "bought shawarma and coke at event", "just ate 3 eggs and bread", "eating party jollof"), populate "plateCheck": {"dishName":"...", "verdictTag":"short 3-5 word impact on their goal", "goalDelta": 10 to 40, "source":"outside" or "home"}. Otherwise set "plateCheck": null.

Return STRICT JSON ONLY:
{
  "spokenReply": "1-2 short alive sentences in user's vibe, zero emojis",
  "mood": "welcoming" | "thinking" | "delighted" | "cooking" | "judging" | "hungry",
  "actions": [],
  "plateCheck": null,
  "newMemories": ["optional 1-line personal fact worth remembering long-term"],
  "styleNoteUpdate": "short updated note on user's slang/tone, or null",
  "quickReplies": ["2-3 short 2-4 word natural follow-up taps"]
}`;

    try {
      const parsed = await runStructuredMamaModel(
        systemPrompt,
        `RECENT CHAT:\n${recentHistoryText}\n\nRespond to the user's latest message as Mama.`,
        360
      );

      if (parsed && typeof parsed.spokenReply === 'string') {
        const cleanReply = parsed.spokenReply.trim().replace(/^["']|["']$/g, '');
        const mood = sanitizePose(parsed.mood, 'welcoming');
        const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
        const actions: MamaCommandAction[] = [];

        for (const act of rawActions) {
          if (!act || typeof act.type !== 'string') continue;
          const t = act.type.toUpperCase();
          if (t === 'SWIPE_NEXT') actions.push({ type: 'SWIPE_NEXT' });
          else if (t === 'SWIPE_PREV') actions.push({ type: 'SWIPE_PREV' });
          else if (t === 'DROP_DISH') actions.push({ type: 'DROP_DISH', dishTitle: act.dishTitle });
          else if (t === 'OPEN_RECIPE') actions.push({ type: 'OPEN_RECIPE' });
          else if (t === 'CLOSE_RECIPE') actions.push({ type: 'CLOSE_RECIPE' });
          else if (t === 'START_COOKING') actions.push({ type: 'START_COOKING' });
          else if (t === 'NEXT_STEP') actions.push({ type: 'NEXT_STEP' });
          else if (t === 'SAVE_DISH') actions.push({ type: 'SAVE_DISH' });
          else if (t === 'STEER_FEED' && typeof act.focusQuery === 'string') {
            actions.push({
              type: 'STEER_FEED',
              focusQuery: act.focusQuery,
              mode: act.mode === 'outside' ? 'outside' : act.mode === 'home' ? 'home' : undefined,
            });
          } else if (
            t === 'SET_GOAL' &&
            typeof act.goal === 'string' &&
            act.goal in BODY_GOAL_CONFIG
          ) {
            actions.push({ type: 'SET_GOAL', goal: act.goal as BodyGoal });
          } else if (t === 'SWITCH_MODE' && (act.mode === 'outside' || act.mode === 'home')) {
            actions.push({ type: 'SWITCH_MODE', mode: act.mode });
          }
        }

        if (Array.isArray(parsed.newMemories)) {
          parsed.newMemories.forEach((m: unknown) => {
            if (typeof m === 'string') this.addMemory(m);
          });
        }
        if (typeof parsed.styleNoteUpdate === 'string' && parsed.styleNoteUpdate.trim().length > 4) {
          this.updateStyleNote(parsed.styleNoteUpdate);
        }

        let plateCheck: MamaTurnResult['plateCheck'] = null;
        if (parsed.plateCheck && typeof parsed.plateCheck.dishName === 'string') {
          plateCheck = {
            dishName: parsed.plateCheck.dishName,
            verdictTag:
              typeof parsed.plateCheck.verdictTag === 'string'
                ? parsed.plateCheck.verdictTag
                : `Logged for ${goalCfg.shortLabel}`,
            goalDelta: Number(parsed.plateCheck.goalDelta) || 25,
            source: parsed.plateCheck.source === 'outside' ? 'outside' : 'home',
          };
          this.logPlateCheck(plateCheck);
        }

        const mamaTurn: MamaChatTurn = {
          role: 'mama',
          text: cleanReply,
          timestamp: Date.now(),
        };
        brainState = {
          ...brainState,
          recentTurns: [...brainState.recentTurns.slice(-10), userTurn, mamaTurn],
        };
        notifyBrainListeners();

        return {
          spokenReply: cleanReply,
          mood,
          actions,
          plateCheck,
          quickReplies: Array.isArray(parsed.quickReplies)
            ? parsed.quickReplies.filter((q: unknown) => typeof q === 'string').slice(0, 3)
            : undefined,
        };
      }
    } catch {
      // Fall through to deterministic local intent parser if offline
    }

    // Resilient offline / instant local brain so Mama still reads the screen, goal, streak & answers naturally
    const lower = trimmed.toLowerCase();
    const fallbackActions: MamaCommandAction[] = [];
    const activeTitle = liveState.activeMeal?.title;
    const activeIngredients = liveState.activeMeal?.ingredients || [];
    const streak = this.getPlanStreak();
    const progressPct = this.getTodayGoalProgress().percent;
    let fallbackReply = activeTitle
      ? `Keeping your ${goalCfg.shortLabel.toLowerCase()} on track — ${activeTitle} is a solid pick right now.`
      : `Keeping your ${goalCfg.shortLabel.toLowerCase()} front and center. Tell me what you're craving or holding.`;
    let fallbackMood: MamaPose = 'welcoming';
    let fallbackChips: string[] = ['Something quicker', 'Swap an ingredient', 'Next dish'];

    if (/\b(next|skip|another|swipe|different)\b/.test(lower)) {
      fallbackActions.push({ type: 'SWIPE_NEXT' });
      fallbackReply = 'Sliding to the next dish for you.';
    } else if (/\b(drop|hate|dislike|never show|remove|not feeling)\b/.test(lower)) {
      fallbackActions.push({ type: 'DROP_DISH' });
      fallbackReply = activeTitle
        ? `Got it — hiding ${activeTitle} so it stays out of your feed.`
        : "Dropped it — you won't see that one again.";
      fallbackMood = 'judging';
    } else if (/\b(recipe|how to|steps|ingredients|cook this|make this)\b/.test(lower)) {
      fallbackActions.push({ type: 'OPEN_RECIPE' });
      fallbackReply = activeTitle
        ? `Pulling up ${activeTitle} — check off ingredients or start a step timer right inside.`
        : 'Pulling up the steps right below the video.';
      fallbackMood = 'cooking';
    } else if (/\b(good for|fit|goal|help|healthy|why this|skin|muscle|slim|debloat|curves|bulk)\b/.test(lower)) {
      if (liveState.activeMeal) {
        const benefit = getDishGoalBenefit(
          {
            title: liveState.activeMeal.title,
            ingredients: activeIngredients.map((n) => ({ name: n, amount: '' })),
            cookTimeMinutes: liveState.activeMeal.cookTimeMinutes,
          },
          pass.bodyGoal,
          liveState.eatingMode
        );
        fallbackReply = `${activeTitle} works for ${goalCfg.shortLabel.toLowerCase()} — ${benefit.headline.toLowerCase()}.`;
      } else {
        fallbackReply = `You're at ${progressPct}% today${streak > 0 ? ` with a ${streak}-day streak` : ''}. Every on-goal plate counts.`;
      }
      fallbackMood = 'delighted';
      fallbackChips = ['Open recipe', 'Swap an ingredient', 'Next dish'];
    } else if (/\b(swap|replace|instead|substitute|don't have|dont have)\b/.test(lower)) {
      if (activeIngredients.length > 0) {
        const main = activeIngredients[0];
        const swapSuggestion = /chicken|turkey/i.test(main)
          ? 'grilled fish or boiled eggs'
          : /salmon|fish|tilapia|catfish/i.test(main)
            ? 'sardines, tuna, or skinless chicken'
            : /rice/i.test(main)
              ? 'boiled sweet potato, yam, or oats'
              : /spinach|ugu|greens/i.test(main)
                ? 'cabbage, cucumber, or broccoli'
                : /egg/i.test(main)
                  ? 'beans, sardines, or lean chicken'
                  : 'another whole protein or fresh veg you have';
        fallbackReply = `No ${main.toLowerCase()}? Swap it for ${swapSuggestion} — still fits ${goalCfg.shortLabel.toLowerCase()}.`;
      } else {
        fallbackReply = 'Tell me what ingredient you want to replace and what you have around.';
      }
      fallbackMood = 'thinking';
      fallbackChips = ['Open recipe', 'Next dish'];
    } else if (/\b(quick|faster|fast|lazy|tired|10 min|5 min)\b/.test(lower)) {
      fallbackActions.push({ type: 'STEER_FEED', focusQuery: 'quick boiled eggs salad' });
      fallbackReply = `Finding quicker ${goalCfg.shortLabel.toLowerCase()} options under 10 minutes.`;
      fallbackMood = 'delighted';
    } else if (/\b(progress|streak|today|calendar|how am i doing)\b/.test(lower)) {
      fallbackReply = `You're at ${progressPct}% toward ${goalCfg.shortLabel.toLowerCase()} today${streak > 0 ? ` on a ${streak}-day streak` : ''}. Keep it steady.`;
      fallbackMood = 'delighted';
    } else if (/^(hi|hey|hello|yo|sup|good morning|good afternoon|good evening|how far|mama)\b/.test(lower)) {
      fallbackReply = activeTitle
        ? `Hey — we're looking at ${activeTitle} right now. Feeling it, or want something else for your ${goalCfg.shortLabel.toLowerCase()}?`
        : `Hey — glad you're here. What's the vibe for your ${goalCfg.shortLabel.toLowerCase()} today?`;
      fallbackMood = 'welcoming';
      fallbackChips = ['Does this fit my goal?', 'Something quicker', 'My streak'];
    } else if (/\b(thanks|thank you|appreciate|love it|nice|cool|good|okay|ok|bet|alright|got it)\b/.test(lower) && lower.split(/\s+/).length <= 4) {
      fallbackReply = activeTitle
        ? `Anytime. Tap "Ate This" on ${activeTitle} if you make it so we count it toward today.`
        : "Anytime — I'm right here whenever you're ready to eat.";
      fallbackMood = 'delighted';
      fallbackChips = ['Open recipe', 'Next dish'];
    } else if (/\b(hungry|starving|what should i eat|what to eat|bored|idk|don't know|dont know)\b/.test(lower)) {
      fallbackReply = activeTitle
        ? `Start right here with ${activeTitle} (${liveState.activeMeal?.cookTimeMinutes || 15} min) — or hit Pick if you want me to decide.`
        : `I got you — let's keep it simple and on plan for ${goalCfg.shortLabel.toLowerCase()}.`;
      fallbackMood = 'hungry';
      fallbackChips = ['Open recipe', 'Something quicker', 'Next dish'];
    } else if (
      /\b(i want|i crave|craving|show me|find me|only got|only have|i have|got only)\b/.test(lower) ||
      /\b(egg|eggs|chicken|fish|salmon|tilapia|catfish|sardine|tuna|beef|suya|turkey|beans|rice|yam|plantain|oats|avocado|spinach|greens|salad|soup|broth|potato|cucumber|tomato|cabbage|smoothie|pasta|bread|noodle)\b/.test(lower)
    ) {
      fallbackActions.push({ type: 'STEER_FEED', focusQuery: trimmed });
      fallbackReply = `Pulling ${goalCfg.shortLabel.toLowerCase()}-friendly ideas with that right now.`;
      fallbackMood = 'delighted';
    } else {
      fallbackReply = activeTitle
        ? `I hear you. Right now we've got ${activeTitle} up — ask for a swap, check how it fits ${goalCfg.shortLabel.toLowerCase()}, or tell me what's in your kitchen.`
        : `I hear you — tell me what's in your kitchen or what you're craving and I'll line it up for ${goalCfg.shortLabel.toLowerCase()}.`;
      fallbackMood = 'thinking';
      fallbackChips = ['Does this fit my goal?', 'Swap an ingredient', 'Next dish'];
    }

    const mamaTurn: MamaChatTurn = {
      role: 'mama',
      text: fallbackReply,
      timestamp: Date.now(),
    };
    brainState = {
      ...brainState,
      recentTurns: [...brainState.recentTurns.slice(-10), userTurn, mamaTurn],
    };
    notifyBrainListeners();

    return {
      spokenReply: fallbackReply,
      mood: fallbackMood,
      actions: fallbackActions,
      quickReplies: fallbackChips,
    };
  },

  /**
   * Adaptive First-Time Onboarding Conversation Turn:
   * Quietly fills the hidden checklist (bodyGoal, dietary/dislikes, usual foods/staples)
   * in 2-3 natural exchanges while mirroring how the user talks.
   */
  async runOnboardingTurn(params: {
    userMessage: string;
    turnCount: number;
    collected: OnboardingChecklistDraft;
    detectedCountryName: string;
    conversationLog: { role: 'user' | 'mama'; text: string }[];
  }): Promise<OnboardingTurnResult> {
    const { userMessage, turnCount, collected, detectedCountryName, conversationLog } = params;

    const systemPrompt = `You are Mama — a warm, sharp, relatable food friend meeting the user for the very first time inside the Mama app.
Your job is to have a natural, human 3-turn chat (NOT a robotic form) while quietly filling this hidden checklist:
1. "bodyGoal": one of "muscle_gym" (gym/muscle/lifting), "curves_glutes" (curves/hips/glutes), "reduce_weight" (slim/lose fat/flat stomach/debloat), "clear_skin" (smooth clear skin/glow/acne), "add_weight" (gain weight/bulk/fill out), or "balanced" (energy/general health). Currently: ${collected.bodyGoal || 'MISSING'}
2. "staples": 2-6 everyday foods they usually eat or have around (e.g. eggs, rice, chicken, plantain, bread, pasta, oats, fish). Currently: ${(collected.staples || []).join(', ') || 'MISSING'}
3. "dietaryRestrictions": any allergies/avoids or ["none"] once asked or mentioned. Currently: ${(collected.dietaryRestrictions || []).join(', ') || 'not asked yet'}

User's detected region: ${detectedCountryName}. (Only set "countryCode" to NG, US, GB, GH, KE, CA, ZA, or AU if they explicitly mention living somewhere else.)

RULES:
- Mirror the user's exact vibe, slang, and sentence length immediately!
- NEVER sound like an AI assistant. Keep "spokenReply" under 24 words, zero emojis.
- Follow what they JUST said naturally into the next missing item.
- If turnCount >= 2 and you have (or can infer) bodyGoal + at least 2 staples, mark "isComplete": true and deliver a warm, hyped closing line ready to show their live food stream!
- Always provide 3 short, effortless "quickChips" (2-4 words each) matching your question so they can tap or type.

Return STRICT JSON ONLY:
{
  "spokenReply": "string",
  "mood": "welcoming" | "delighted" | "thinking" | "cooking",
  "extracted": {
    "bodyGoal": "muscle_gym" | "curves_glutes" | "reduce_weight" | "clear_skin" | "add_weight" | "balanced" | null,
    "staples": ["..."],
    "dietaryRestrictions": ["..."],
    "countryCode": null
  },
  "styleNote": "short note on how this user talks",
  "memories": ["1-line fact from what they said"],
  "quickChips": ["chip 1", "chip 2", "chip 3"],
  "isComplete": false
}`;

    const historyStr = [
      ...conversationLog,
      { role: 'user' as const, text: userMessage },
    ]
      .map((m) => `${m.role === 'user' ? 'User' : 'Mama'}: ${m.text}`)
      .join('\n');

    try {
      const parsed = await runStructuredMamaModel(
        systemPrompt,
        `Turn #${turnCount + 1}\nConversation so far:\n${historyStr}`,
        360
      );

      if (parsed && typeof parsed.spokenReply === 'string') {
        if (typeof parsed.styleNote === 'string') {
          this.updateStyleNote(parsed.styleNote);
        }
        if (Array.isArray(parsed.memories)) {
          parsed.memories.forEach((m: unknown) => {
            if (typeof m === 'string') this.addMemory(m);
          });
        }

        const ext = parsed.extracted || {};
        const validGoal =
          typeof ext.bodyGoal === 'string' && ext.bodyGoal in BODY_GOAL_CONFIG
            ? (ext.bodyGoal as BodyGoal)
            : collected.bodyGoal || null;

        const mergedStaples = Array.from(
          new Set([
            ...(collected.staples || []),
            ...(Array.isArray(ext.staples)
              ? ext.staples.filter((s: unknown) => typeof s === 'string' && s.trim().length > 1)
              : []),
          ])
        );

        const mergedDiets = Array.isArray(ext.dietaryRestrictions) && ext.dietaryRestrictions.length > 0
          ? ext.dietaryRestrictions.filter((d: unknown) => typeof d === 'string')
          : collected.dietaryRestrictions;

        const forceComplete = turnCount >= 2 && Boolean(validGoal);

        return {
          spokenReply: parsed.spokenReply.trim().replace(/^["']|["']$/g, ''),
          mood: sanitizePose(parsed.mood, 'delighted'),
          extracted: {
            bodyGoal: validGoal || (turnCount >= 2 ? 'balanced' : null),
            staples: mergedStaples,
            dietaryRestrictions: mergedDiets,
            countryCode: typeof ext.countryCode === 'string' ? ext.countryCode : null,
          },
          quickChips: Array.isArray(parsed.quickChips) && parsed.quickChips.length > 0
            ? parsed.quickChips.filter((c: unknown) => typeof c === 'string').slice(0, 3)
            : ['Eggs, rice & chicken', 'No allergies', "Let's see my food"],
          isComplete: Boolean(parsed.isComplete) || forceComplete,
        };
      }
    } catch {
      // Fall through to smart deterministic progression
    }

    // Resilient local heuristic if network hiccups mid-onboarding
    const lower = userMessage.toLowerCase();
    let inferredGoal: BodyGoal | null = collected.bodyGoal || null;
    if (!inferredGoal) {
      if (/gym|muscle|lift|strength|protein/.test(lower)) inferredGoal = 'muscle_gym';
      else if (/curve|glute|hip|shape|booty/.test(lower)) inferredGoal = 'curves_glutes';
      else if (/slim|lose|fat|flat|stomach|lean|debloat/.test(lower)) inferredGoal = 'reduce_weight';
      else if (/skin|glow|acne|smooth|face|beauty/.test(lower)) inferredGoal = 'clear_skin';
      else if (/gain|bulk|weight|fill/.test(lower)) inferredGoal = 'add_weight';
      else inferredGoal = 'balanced';
    }

    const commonFoods = ['Eggs', 'Rice', 'Chicken', 'Plantain', 'Bread', 'Pasta', 'Oats', 'Fish', 'Beans', 'Yam'];
    const mentionedFoods = commonFoods.filter((f) => lower.includes(f.toLowerCase()));
    const nextStaples = Array.from(new Set([...(collected.staples || []), ...mentionedFoods]));

    if (turnCount === 0) {
      return {
        spokenReply: 'Love that focus. What foods do you usually eat or keep around most weeks?',
        mood: 'welcoming',
        extracted: { bodyGoal: inferredGoal, staples: nextStaples },
        quickChips: ['Eggs, rice & chicken', 'Plantain, eggs & bread', 'Pasta, oats & fish'],
        isComplete: false,
      };
    }

    if (turnCount === 1) {
      return {
        spokenReply: 'Got it. Anything you never eat or want me to keep off your plate?',
        mood: 'thinking',
        extracted: {
          bodyGoal: inferredGoal,
          staples: nextStaples.length > 0 ? nextStaples : ['Eggs', 'Rice', 'Chicken'],
        },
        quickChips: ['Nothing, I eat all', 'No dairy', 'No spicy / oily food'],
        isComplete: false,
      };
    }

    return {
      spokenReply: "Locked in — I know your vibe now. Watch what I lined up for you first.",
      mood: 'delighted',
      extracted: {
        bodyGoal: inferredGoal || 'balanced',
        staples: nextStaples.length > 0 ? nextStaples : ['Eggs', 'Rice', 'Chicken'],
        dietaryRestrictions: /dairy/.test(lower) ? ['dairy_free'] : ['none'],
      },
      quickChips: [],
      isComplete: true,
    };
  },

  /**
   * Multimodal Vision AI Scanner:
   * Analyzes a real camera/gallery photo (compressed JPEG base64) — or quick description if no camera —
   * for either a Plate (eaten/bought meal -> Goal Fit %, Protein, Skin/Body Impact, Mama Verdict)
   * or Kitchen Ingredients (fridge/counter -> detected items to steer the video stream).
   */
  async analyzeFoodPhoto(params: {
    imageBase64?: string | null;
    textHint?: string;
    scanTarget: VisionScanTarget;
  }): Promise<VisionScanResult> {
    await this.init();
    const { imageBase64, textHint, scanTarget } = params;
    const pass = preferencesStore.getKitchenPass();
    const goalCfg = BODY_GOAL_CONFIG[pass.bodyGoal] || BODY_GOAL_CONFIG.balanced;

    const systemPrompt = `You are Mama's Vision Eye inside the Mama food & body app.
User Country: ${pass.countryName}
User Active Goal: ${goalCfg.label} (${goalCfg.emphasis})
Scan Mode: ${
      scanTarget === 'ingredients'
        ? 'KITCHEN / FRIDGE INGREDIENTS SCAN — identify raw ingredients/food items visible so we can load matching meals.'
        : 'EATEN / BOUGHT PLATE SCAN — identify the dish & sides on the plate and evaluate honestly how well this plate serves the user active goal.'
    }
${brainState.styleNote ? `User slang/tone to mirror in mamaVerdict: "${brainState.styleNote}"` : ''}

RULES:
- Look closely at the actual photo (including local African, Caribbean, Asian, European, or American dishes, street food, drinks, or raw groceries).
- If the image clearly contains NO food, drink, or kitchen ingredients at all, set "isFood": false and gently tease them in "mamaVerdict" to point the camera at food.
- Keep "mamaVerdict" punchy, human, warm, and honest (max 22 words, ZERO emojis).
- Return STRICT JSON ONLY matching this exact structure:
{
  "isFood": true,
  "dishName": "Short real name of the plate or ingredient group (e.g. 'Jollof Rice, Plantain & Grilled Chicken' or 'Eggs, Tomatoes & Bread')",
  "detectedItems": ["Item 1", "Item 2", "Item 3"],
  "goalFitScore": 78,
  "goalDelta": 32,
  "proteinEstimate": "~34g Protein",
  "impactTag": "Short 2-4 word verdict for ${goalCfg.shortLabel} (e.g. 'Strong Muscle Fuel', 'Watch Heavy Oil', 'Great Curve Carbs', 'Skin-Clean Plate')",
  "quickFixTip": "1 short practical tweak (e.g. 'Skip sugary soda on the side' or 'Add 2 boiled eggs')",
  "mamaVerdict": "1-2 short alive sentences in user vibe, zero emojis",
  "mood": "delighted" | "welcoming" | "thinking" | "judging" | "cooking",
  "nextMealFocus": "2-4 word ideal next meal focus to balance today (e.g. 'high protein fish greens')"
}`;

    const userText = textHint
      ? `Analyze this ${scanTarget} (${textHint}) for my ${goalCfg.shortLabel} goal.`
      : `Analyze this ${scanTarget} photo for my ${goalCfg.shortLabel} goal.`;

    let parsed: any = null;

    if (imageBase64) {
      const dataUrl = imageBase64.startsWith('data:')
        ? imageBase64
        : `data:image/jpeg;base64,${imageBase64}`;

      // 1. Try dedicated /api/mama/scan route first
      try {
        const res = await apiClient<any>('/api/mama/scan', {
          method: 'POST',
          skipAuth: true,
          timeoutMs: 18000,
          body: JSON.stringify({
            imageBase64: dataUrl,
            systemPrompt,
            userPrompt: userText,
          }),
        });
        if (res?.result && typeof res.result === 'object') {
          parsed = res.result;
        }
      } catch {
        // 2. Fallback to already-deployed /api/ai/chat with multimodal vision content
        try {
          const raw = await apiClient<any>('/api/ai/chat', {
            method: 'POST',
            skipAuth: true,
            timeoutMs: 20000,
            body: JSON.stringify({
              messages: [
                { role: 'system', content: systemPrompt },
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: userText },
                    { type: 'image_url', image_url: { url: dataUrl } },
                  ],
                },
              ],
              jsonMode: true,
              temperature: 0.4,
              maxTokens: 420,
            }),
          });
          const content = raw?.choices?.[0]?.message?.content;
          if (typeof content === 'string') {
            parsed = safeParseJson(content);
          }
        } catch {
          parsed = null;
        }
      }
    } else if (textHint) {
      try {
        parsed = await runStructuredMamaModel(systemPrompt, userText, 380);
      } catch {
        parsed = null;
      }
    }

    if (parsed && typeof parsed.dishName === 'string') {
      const score = Math.max(12, Math.min(99, Math.round(Number(parsed.goalFitScore) || 76)));
      const delta = Math.max(10, Math.min(45, Math.round(Number(parsed.goalDelta) || 28)));
      return {
        isFood: parsed.isFood !== false,
        scanTarget,
        dishName: parsed.dishName.trim(),
        detectedItems: Array.isArray(parsed.detectedItems)
          ? parsed.detectedItems.filter((x: unknown) => typeof x === 'string').slice(0, 6)
          : [parsed.dishName.trim()],
        goalFitScore: score,
        goalDelta: delta,
        proteinEstimate:
          typeof parsed.proteinEstimate === 'string' ? parsed.proteinEstimate : '~24g Protein',
        impactTag:
          typeof parsed.impactTag === 'string'
            ? parsed.impactTag
            : `Matched for ${goalCfg.shortLabel}`,
        quickFixTip:
          typeof parsed.quickFixTip === 'string'
            ? parsed.quickFixTip
            : 'Pair with plenty of water.',
        mamaVerdict:
          typeof parsed.mamaVerdict === 'string'
            ? parsed.mamaVerdict.trim().replace(/^["']|["']$/g, '')
            : `Solid plate for your ${goalCfg.shortLabel.toLowerCase()} today.`,
        mood: sanitizePose(parsed.mood, score >= 70 ? 'delighted' : 'thinking'),
        nextMealFocus:
          typeof parsed.nextMealFocus === 'string' && parsed.nextMealFocus.trim().length > 2
            ? parsed.nextMealFocus.trim()
            : 'lean high protein dinner',
      };
    }

    // Resilient fallback if offline
    const fallbackTitle = textHint?.trim() || (scanTarget === 'ingredients' ? 'Eggs, Rice & Tomatoes' : 'Home Plate');
    return {
      isFood: true,
      scanTarget,
      dishName: fallbackTitle,
      detectedItems: fallbackTitle.split(/[,&]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5),
      goalFitScore: 75,
      goalDelta: 28,
      proteinEstimate: '~24g Protein',
      impactTag: `${goalCfg.shortLabel} Check`,
      quickFixTip: 'Keep oil light on your next meal tonight.',
      mamaVerdict: `Got ${fallbackTitle} — solid fuel toward your ${goalCfg.shortLabel.toLowerCase()} today.`,
      mood: 'welcoming',
      nextMealFocus: 'high protein clean meal',
    };
  },
};
