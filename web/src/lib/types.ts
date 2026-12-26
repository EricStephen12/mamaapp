export type GoalId =
  | 'clear_skin'
  | 'reduce_weight'
  | 'muscle_gym'
  | 'curves_glutes'
  | 'add_weight'
  | 'balanced';

export type MealPeriod = 'all' | 'morning' | 'lunch' | 'dinner' | 'late_night';

export interface GoalOption {
  id: GoalId;
  label: string;
  shortLabel: string;
  note: string;
}

export interface MealItem {
  id: string;
  title: string;
  tag: string;
  time: number;
  estCostUsd: number;
  timeOfDay: 'morning' | 'lunch' | 'dinner' | 'late_night';
  video: string;
  poster: string;
  author: string;
  ingredients: [string, string][];
  steps: string[];
  mamaTip?: string;
  source?: 'ai' | 'catalog';
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export interface PlateLog {
  id: string;
  dishName: string;
  verdictTag: string;
  goalDelta: number;
  dateKey: string;
  source?: 'home' | 'outside';
}

export interface PlannedMeal {
  id: string;
  dateKey: string;
  mealId: string;
  title: string;
  mode: 'home' | 'outside';
  timeMinutes: number;
  ingredients: [string, string][];
  addedAt: number;
}

export interface CountryConfig {
  id: string;
  name: string;
  currencyCode: string;
  currencySymbol: string;
  usdRate: number;
  defaultWeeklyBudget: number;
  proMonthly: string;
  proYearly: string;
}

export interface KitchenPassPrefs {
  country: string;
  currencyCode: string;
  currencySymbol: string;
  weeklyBudget: number;
  spentThisWeek?: number;
  cookingGear: 'one_pan' | 'air_fryer' | 'full_kitchen';
  timeLimitMinutes: 15 | 25 | 45;
  cuisineAnchor: 'african_caribbean' | 'weeknight_comfort' | 'global';
  dietaryRestrictions: string[];
  favoriteStaples?: string[];
  neverShowDishes: string[];
  notificationsEnabled?: boolean;
  isPro: boolean;
}

export type PantryCategory =
  | 'freshProduce'
  | 'proteins'
  | 'pantryStaples'
  | 'seasonings';

export interface PantryItemRecord {
  id?: string;
  name: string;
  quantity?: string | null;
  unit?: string | null;
  category?: PantryCategory | string;
  spoilDays?: number | null;
  addedAt?: string;
  updatedAt?: string;
}

export interface CalendarEntryRecord {
  id: string;
  dateKey: string;
  mealId?: string | null;
  dishTitle: string;
  status: 'planned' | 'cooked' | 'ordered';
  source: 'home' | 'outside';
  goalDelta: number;
  verdictTag?: string | null;
  cookTimeMinutes?: number | null;
  ingredients?: [string, string][] | null;
  createdAt?: string;
}

export interface MamaMemoryRecord {
  id: string;
  kind: string;
  text: string;
  createdAt?: string;
}

export type VisionScanTarget = 'plate' | 'ingredients';

export interface VisionScanResult {
  isFood: boolean;
  scanTarget: VisionScanTarget;
  dishName: string;
  detectedItems: string[];
  pantryItems?: PantryItemRecord[];
  goalFitScore: number;
  goalDelta: number;
  proteinEstimate: string;
  impactTag: string;
  quickFixTip: string;
  mamaVerdict: string;
}

export type MamaClientAction =
  | { type: 'SWIPE_NEXT' }
  | { type: 'SWIPE_PREV' }
  | { type: 'DROP_DISH' }
  | { type: 'OPEN_RECIPE' }
  | { type: 'SAVE_DISH' }
  | { type: 'PICK_RANDOM' }
  | { type: 'SET_GOAL'; goal: GoalId }
  | { type: 'STEER_FEED'; query: string };
