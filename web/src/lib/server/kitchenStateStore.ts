import 'server-only';
import { BACKEND_URL, isValidGuestId } from './mamaBackend';
import type {
  CalendarEntryRecord,
  MamaMemoryRecord,
  PantryItemRecord,
  SessionUser,
  UserItemPriceRecord,
} from '@/lib/types';

export interface SavedMealRecord {
  id: string;
  mealId: string;
  title: string;
  type?: string;
  cookTime?: string;
  cost?: string;
  costNumeric?: number;
  imageUrl?: string;
  recipeSteps?: string[];
  ingredients?: [string, string][];
  savedAt?: string;
}

export interface DecisionRecord {
  id: string;
  dishId: string;
  dishTitle: string;
  action: string;
  mealCost?: number;
  passReason?: string | null;
  createdAt?: string;
}

export interface TasteProfileSnapshot {
  cuisineAnchor: string;
  cookingGear: string;
  timeLimitMinutes: number;
  dietaryRestrictions: string[];
}

export interface KitchenStateSnapshot {
  actor: {
    id: string;
    isGuest: boolean;
    guestId: string | null;
    email: string | null;
    name: string;
    country: string;
    countryName?: string;
    currencyCode: string;
    currencySymbol: string;
    weeklyBudget: number;
    spentThisWeek: number;
    bodyGoal: string;
    scansUsed: number;
    isPro: boolean;
  };
  tasteProfile: TasteProfileSnapshot | null;
  pantry: PantryItemRecord[];
  calendar: CalendarEntryRecord[];
  savedMeals: SavedMealRecord[];
  decisions: DecisionRecord[];
  memories: MamaMemoryRecord[];
  itemPrices: UserItemPriceRecord[];
  storageSource?: 'postgres' | 'dev_fallback';
}

export interface KitchenStatePatchInput {
  bodyGoal?: string;
  incrementScans?: boolean;
  scansUsed?: number;
  preferences?: {
    country?: string;
    countryName?: string;
    currencyCode?: string;
    currencySymbol?: string;
    weeklyBudget?: number;
    spentThisWeek?: number;
    cuisineAnchor?: string;
    cookingGear?: string;
    timeLimitMinutes?: number;
    dietaryRestrictions?: string[];
    isPro?: boolean;
  };
  pantry?: PantryItemRecord[];
  calendarEntry?: Partial<CalendarEntryRecord> & { dateKey: string; dishTitle: string };
  deleteCalendarId?: string;
  memory?: { id?: string; kind?: string; text: string };
  deleteMemoryId?: string;
  decision?: {
    id?: string;
    dishId: string;
    dishTitle: string;
    action: string;
    mealCost?: number;
    passReason?: string | null;
  };
  deleteDecisionId?: string;
}

declare global {
  // Persists across Next.js dev hot-reloads without requiring node:fs in production workerd
  // eslint-disable-next-line no-var
  var __mamaDevKitchenStore: Map<string, KitchenStateSnapshot> | undefined;
  // eslint-disable-next-line no-var
  var __mamaDevKitchenLoadedFromDisk: boolean | undefined;
}

function loadDevStoreFromDisk(map: Map<string, KitchenStateSnapshot>) {
  if (process.env.NODE_ENV !== 'development' || globalThis.__mamaDevKitchenLoadedFromDisk) {
    return;
  }
  globalThis.__mamaDevKitchenLoadedFromDisk = true;
  try {
    const req = eval('require') as NodeRequire;
    const fs = req('node:fs') as typeof import('node:fs');
    const path = req('node:path') as typeof import('node:path');
    const filePath = path.join(process.cwd(), '.next', 'cache', 'mama-dev-kitchen.json');
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, KitchenStateSnapshot>;
      for (const [k, v] of Object.entries(parsed || {})) {
        if (v && v.actor) map.set(k, v);
      }
    }
  } catch {
    // non-fatal in sandbox/edge
  }
}

function persistDevStoreToDisk(map: Map<string, KitchenStateSnapshot>) {
  if (process.env.NODE_ENV !== 'development') return;
  try {
    const req = eval('require') as NodeRequire;
    const fs = req('node:fs') as typeof import('node:fs');
    const path = req('node:path') as typeof import('node:path');
    const dir = path.join(process.cwd(), '.next', 'cache');
    fs.mkdirSync(dir, { recursive: true });
    const obj: Record<string, KitchenStateSnapshot> = {};
    for (const [k, v] of map.entries()) obj[k] = v;
    fs.writeFileSync(path.join(dir, 'mama-dev-kitchen.json'), JSON.stringify(obj), 'utf8');
  } catch {
    // non-fatal
  }
}

function getFallbackMap(): Map<string, KitchenStateSnapshot> {
  if (!globalThis.__mamaDevKitchenStore) {
    globalThis.__mamaDevKitchenStore = new Map<string, KitchenStateSnapshot>();
  }
  loadDevStoreFromDisk(globalThis.__mamaDevKitchenStore);
  return globalThis.__mamaDevKitchenStore;
}

let backendUnreachableUntil = 0;

function actorKey(user: SessionUser | null, guestId: string): string {
  if (user && user.id) return `user:${user.id}`;
  if (user && user.email) return `email:${user.email.toLowerCase()}`;
  return `guest:${guestId}`;
}

function getOrInitFallbackSnapshot(
  user: SessionUser | null,
  guestId: string,
  countryHint = 'US'
): KitchenStateSnapshot {
  const store = getFallbackMap();
  const key = actorKey(user, guestId);
  const existing = store.get(key);
  if (existing) {
    if (!Array.isArray(existing.itemPrices)) existing.itemPrices = [];
    return existing;
  }

  const isNg = countryHint.toUpperCase() === 'NG';
  const created: KitchenStateSnapshot = {
    actor: {
      id: user?.id || guestId,
      isGuest: !user,
      guestId: user ? null : guestId,
      email: user?.email || null,
      name: user?.name || 'Guest Chef',
      country: isNg ? 'NG' : 'US',
      countryName: isNg ? 'Nigeria' : 'United States',
      currencyCode: isNg ? 'NGN' : 'USD',
      currencySymbol: isNg ? '₦' : '$',
      weeklyBudget: isNg ? 35000 : 75,
      spentThisWeek: 0,
      bodyGoal: 'balanced',
      scansUsed: 0,
      isPro: false,
    },
    tasteProfile: null,
    pantry: [],
    calendar: [],
    savedMeals: [],
    decisions: [],
    memories: [],
    itemPrices: [],
    storageSource: 'dev_fallback',
  };
  store.set(key, created);
  return created;
}

export function applyLocalPatch(
  snap: KitchenStateSnapshot,
  patch: KitchenStatePatchInput
): KitchenStateSnapshot {
  if (typeof patch.bodyGoal === 'string' && patch.bodyGoal.trim()) {
    snap.actor.bodyGoal = patch.bodyGoal.trim();
  }
  // Security: never allow client patches to reset scansUsed or self-grant Pro.
  if (patch.incrementScans === true) {
    snap.actor.scansUsed = (snap.actor.scansUsed || 0) + 1;
  }

  if (patch.preferences) {
    const p = patch.preferences;
    if (p.country) snap.actor.country = p.country;
    if (p.countryName) snap.actor.countryName = p.countryName;
    if (p.currencyCode) snap.actor.currencyCode = p.currencyCode;
    if (p.currencySymbol) snap.actor.currencySymbol = p.currencySymbol;
    if (typeof p.weeklyBudget === 'number') snap.actor.weeklyBudget = p.weeklyBudget;
    if (typeof p.spentThisWeek === 'number') snap.actor.spentThisWeek = p.spentThisWeek;

    if (
      p.cuisineAnchor ||
      p.cookingGear ||
      p.timeLimitMinutes ||
      Array.isArray(p.dietaryRestrictions)
    ) {
      const prev = snap.tasteProfile || {
        cuisineAnchor: 'african_caribbean',
        cookingGear: 'one_pan',
        timeLimitMinutes: 25,
        dietaryRestrictions: [],
      };
      snap.tasteProfile = {
        cuisineAnchor: p.cuisineAnchor || prev.cuisineAnchor,
        cookingGear: p.cookingGear || prev.cookingGear,
        timeLimitMinutes: Number(p.timeLimitMinutes) || prev.timeLimitMinutes,
        dietaryRestrictions: Array.isArray(p.dietaryRestrictions)
          ? p.dietaryRestrictions
          : prev.dietaryRestrictions,
      };
    }
  }

  if (Array.isArray(patch.pantry)) {
    const nowIso = new Date().toISOString();
    snap.pantry = patch.pantry
      .filter((item) => item && typeof item.name === 'string' && item.name.trim())
      .map((item, idx) => ({
        id: item.id || `pi_${Date.now()}_${idx}`,
        name: item.name.trim(),
        quantity: item.quantity ? String(item.quantity).trim() : null,
        unit: item.unit ? String(item.unit).trim() : null,
        category: item.category || 'pantryStaples',
        spoilDays:
          typeof item.spoilDays === 'number' && Number.isFinite(item.spoilDays)
            ? Math.max(1, Math.round(item.spoilDays))
            : null,
        addedAt: item.addedAt || nowIso,
        updatedAt: nowIso,
      }));
  }

  if (typeof patch.deleteCalendarId === 'string' && patch.deleteCalendarId.trim()) {
    snap.calendar = snap.calendar.filter((c) => c.id !== patch.deleteCalendarId);
  }

  if (patch.calendarEntry && patch.calendarEntry.dateKey && patch.calendarEntry.dishTitle) {
    const ce = patch.calendarEntry;
    const status: CalendarEntryRecord['status'] =
      ce.status === 'cooked' || ce.status === 'ordered' ? ce.status : 'planned';
    const source: CalendarEntryRecord['source'] = ce.source === 'outside' ? 'outside' : 'home';
    const newEntry: CalendarEntryRecord = {
      id: ce.id || `cal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dateKey: ce.dateKey,
      mealId: ce.mealId || null,
      dishTitle: ce.dishTitle.trim(),
      status,
      source,
      goalDelta: Number(ce.goalDelta) || 34,
      verdictTag: ce.verdictTag || null,
      cookTimeMinutes:
        typeof ce.cookTimeMinutes === 'number' ? Math.round(ce.cookTimeMinutes) : null,
      ingredients: ce.ingredients || null,
      createdAt: new Date().toISOString(),
    };
    snap.calendar = [newEntry, ...snap.calendar].slice(0, 180);
  }

  if (typeof patch.deleteMemoryId === 'string' && patch.deleteMemoryId.trim()) {
    snap.memories = snap.memories.filter((m) => m.id !== patch.deleteMemoryId);
  }

  if (patch.memory && typeof patch.memory.text === 'string' && patch.memory.text.trim()) {
    const text = patch.memory.text.trim().slice(0, 280);
    const exists = snap.memories.some(
      (m) =>
        (patch.memory?.id && m.id === patch.memory.id) ||
        m.text.toLowerCase() === text.toLowerCase()
    );
    if (!exists) {
      snap.memories = [
        {
          id: patch.memory.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: patch.memory.kind || 'note',
          text,
          createdAt: new Date().toISOString(),
        },
        ...snap.memories,
      ].slice(0, 60);
    }
  }

  if (typeof patch.deleteDecisionId === 'string' && patch.deleteDecisionId.trim()) {
    snap.decisions = snap.decisions.filter((d) => d.id !== patch.deleteDecisionId);
  }

  if (patch.decision && patch.decision.dishTitle) {
    const dec = patch.decision;
    snap.decisions = [
      {
        id: dec.id || `dec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dishId: dec.dishId || 'dish-unknown',
        dishTitle: dec.dishTitle.trim(),
        action: dec.action || 'cooked',
        mealCost: Number(dec.mealCost) || 0,
        passReason: dec.passReason || null,
        createdAt: new Date().toISOString(),
      },
      ...snap.decisions.filter((d) => !(dec.id && d.id === dec.id)),
    ].slice(0, 80);
  }

  return snap;
}

export function mergeFallbackGuestIntoUser(
  guestId: string | null | undefined,
  user: SessionUser
): boolean {
  if (!isValidGuestId(guestId)) return false;
  const store = getFallbackMap();
  const gKey = `guest:${guestId.trim()}`;
  const guestSnap = store.get(gKey);
  if (!guestSnap) return false;

  const target = getOrInitFallbackSnapshot(user, guestId.trim(), guestSnap.actor.country);

  const pantryNames = new Set(target.pantry.map((p) => p.name.toLowerCase()));
  for (const item of guestSnap.pantry) {
    if (!pantryNames.has(item.name.toLowerCase())) {
      target.pantry.push(item);
      pantryNames.add(item.name.toLowerCase());
    }
  }

  const savedTitles = new Set(target.savedMeals.map((s) => s.title.toLowerCase()));
  for (const meal of guestSnap.savedMeals) {
    if (!savedTitles.has(meal.title.toLowerCase())) {
      target.savedMeals.push(meal);
      savedTitles.add(meal.title.toLowerCase());
    }
  }

  const calKeys = new Set(
    target.calendar.map((c) => `${c.dateKey}::${c.dishTitle.toLowerCase()}::${c.status}`)
  );
  for (const entry of guestSnap.calendar) {
    const k = `${entry.dateKey}::${entry.dishTitle.toLowerCase()}::${entry.status}`;
    if (!calKeys.has(k)) {
      target.calendar.push(entry);
      calKeys.add(k);
    }
  }

  const memKeys = new Set(target.memories.map((m) => m.text.toLowerCase()));
  for (const mem of guestSnap.memories) {
    if (!memKeys.has(mem.text.toLowerCase())) {
      target.memories.push(mem);
      memKeys.add(mem.text.toLowerCase());
    }
  }

  const priceKeys = new Set(
    (target.itemPrices || []).map(
      (p) =>
        `${p.itemKey.toLowerCase()}::${p.unit.toLowerCase()}::${p.country.toUpperCase()}::${p.currencyCode.toUpperCase()}`
    )
  );
  for (const gp of guestSnap.itemPrices || []) {
    const pk = `${gp.itemKey.toLowerCase()}::${gp.unit.toLowerCase()}::${gp.country.toUpperCase()}::${gp.currencyCode.toUpperCase()}`;
    if (!priceKeys.has(pk)) {
      target.itemPrices.push(gp);
      priceKeys.add(pk);
    }
  }

  target.decisions = [...guestSnap.decisions, ...target.decisions].slice(0, 80);
  if (!target.tasteProfile && guestSnap.tasteProfile) {
    target.tasteProfile = { ...guestSnap.tasteProfile };
  }
  target.actor.scansUsed = Math.max(target.actor.scansUsed, guestSnap.actor.scansUsed);
  if (target.actor.bodyGoal === 'balanced' && guestSnap.actor.bodyGoal !== 'balanced') {
    target.actor.bodyGoal = guestSnap.actor.bodyGoal;
  }

  store.delete(gKey);
  store.set(actorKey(user, guestId.trim()), target);
  persistDevStoreToDisk(store);
  return true;
}

async function fetchBackendJson<T>(
  path: string,
  init: RequestInit & { headers: Record<string, string> }
): Promise<{ ok: true; data: T } | { ok: false }> {
  if (Date.now() < backendUnreachableUntil) {
    return { ok: false };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      ...init,
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false };
    }
    backendUnreachableUntil = 0;
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch {
    backendUnreachableUntil = Date.now() + 60_000;
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function loadActorKitchenState(ctx: {
  user: SessionUser | null;
  guestId: string;
  headers: Record<string, string>;
  countryHint?: string;
}): Promise<KitchenStateSnapshot> {
  const upstream = await fetchBackendJson<KitchenStateSnapshot>('/api/kitchen/state', {
    method: 'GET',
    headers: ctx.headers,
  });
  if (upstream.ok && upstream.data?.actor) {
    return { ...upstream.data, storageSource: 'postgres' };
  }
  return getOrInitFallbackSnapshot(ctx.user, ctx.guestId, ctx.countryHint);
}

export async function patchActorKitchenState(
  ctx: {
    user: SessionUser | null;
    guestId: string;
    headers: Record<string, string>;
    countryHint?: string;
  },
  patch: KitchenStatePatchInput
): Promise<KitchenStateSnapshot> {
  const upstream = await fetchBackendJson<KitchenStateSnapshot>('/api/kitchen/state', {
    method: 'PATCH',
    headers: {
      ...ctx.headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patch),
  });
  if (upstream.ok && upstream.data?.actor) {
    return { ...upstream.data, storageSource: 'postgres' };
  }

  const snap = getOrInitFallbackSnapshot(ctx.user, ctx.guestId, ctx.countryHint);
  const updated = applyLocalPatch(snap, patch);
  persistDevStoreToDisk(getFallbackMap());
  return updated;
}

export async function replaceActorPantry(
  ctx: {
    user: SessionUser | null;
    guestId: string;
    headers: Record<string, string>;
  },
  items: PantryItemRecord[]
): Promise<{ items: PantryItemRecord[]; storageSource: 'postgres' | 'dev_fallback' }> {
  const upstream = await fetchBackendJson<{ items?: PantryItemRecord[] }>(
    '/api/kitchen/pantry',
    {
      method: 'PUT',
      headers: {
        ...ctx.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items }),
    }
  );
  if (upstream.ok && Array.isArray(upstream.data?.items)) {
    return { items: upstream.data.items, storageSource: 'postgres' };
  }

  const snap = getOrInitFallbackSnapshot(ctx.user, ctx.guestId);
  applyLocalPatch(snap, { pantry: items });
  persistDevStoreToDisk(getFallbackMap());
  return { items: snap.pantry, storageSource: 'dev_fallback' };
}

export async function upsertActorItemPrice(
  ctx: {
    user: SessionUser | null;
    guestId: string;
    headers: Record<string, string>;
  },
  record: UserItemPriceRecord
): Promise<{ prices: UserItemPriceRecord[]; storageSource: 'postgres' | 'dev_fallback' }> {
  const upstream = await fetchBackendJson<{ prices?: UserItemPriceRecord[] }>(
    '/api/kitchen/prices',
    {
      method: 'PUT',
      headers: {
        ...ctx.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(record),
    }
  );
  if (upstream.ok && Array.isArray(upstream.data?.prices)) {
    return { prices: upstream.data.prices, storageSource: 'postgres' };
  }

  const snap = getOrInitFallbackSnapshot(ctx.user, ctx.guestId, record.country);
  const nowIso = new Date().toISOString();
  const clean: UserItemPriceRecord = {
    id: record.id || `uip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemKey: record.itemKey.trim().toLowerCase(),
    itemName: record.itemName.trim() || record.itemKey.trim(),
    unit: record.unit.trim().toLowerCase() || 'portion',
    country: record.country.trim().toUpperCase(),
    currencyCode: record.currencyCode.trim().toUpperCase(),
    unitPrice: Number(record.unitPrice),
    updatedAt: nowIso,
  };

  snap.itemPrices = [
    clean,
    ...(snap.itemPrices || []).filter(
      (p) =>
        !(
          p.itemKey.toLowerCase() === clean.itemKey &&
          p.unit.toLowerCase() === clean.unit &&
          p.country.toUpperCase() === clean.country &&
          p.currencyCode.toUpperCase() === clean.currencyCode
        )
    ),
  ].slice(0, 200);

  persistDevStoreToDisk(getFallbackMap());
  return { prices: snap.itemPrices, storageSource: 'dev_fallback' };
}

export async function deleteActorItemPrice(
  ctx: {
    user: SessionUser | null;
    guestId: string;
    headers: Record<string, string>;
  },
  filter: { itemKey: string; unit?: string; country: string; currencyCode?: string }
): Promise<{ prices: UserItemPriceRecord[]; storageSource: 'postgres' | 'dev_fallback' }> {
  const upstream = await fetchBackendJson<{ prices?: UserItemPriceRecord[] }>(
    '/api/kitchen/prices',
    {
      method: 'DELETE',
      headers: {
        ...ctx.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(filter),
    }
  );
  if (upstream.ok && Array.isArray(upstream.data?.prices)) {
    return { prices: upstream.data.prices, storageSource: 'postgres' };
  }

  const snap = getOrInitFallbackSnapshot(ctx.user, ctx.guestId, filter.country);
  const kLow = filter.itemKey.trim().toLowerCase();
  const cUp = filter.country.trim().toUpperCase();
  const uLow = filter.unit?.trim().toLowerCase();
  const curUp = filter.currencyCode?.trim().toUpperCase();

  snap.itemPrices = (snap.itemPrices || []).filter((p) => {
    if (p.itemKey.toLowerCase() !== kLow || p.country.toUpperCase() !== cUp) return true;
    if (uLow && p.unit.toLowerCase() !== uLow) return true;
    if (curUp && p.currencyCode.toUpperCase() !== curUp) return true;
    return false;
  });

  persistDevStoreToDisk(getFallbackMap());
  return { prices: snap.itemPrices, storageSource: 'dev_fallback' };
}

export function getFallbackSavedMeals(user: SessionUser | null, guestId: string) {
  return getOrInitFallbackSnapshot(user, guestId).savedMeals;
}

export function upsertFallbackSavedMeal(
  user: SessionUser | null,
  guestId: string,
  meal: Partial<SavedMealRecord> & { title: string }
) {
  const snap = getOrInitFallbackSnapshot(user, guestId);
  const mealId = meal.mealId || `meal-${Date.now()}`;
  snap.savedMeals = [
    {
      id: meal.id || `sm_${Date.now()}`,
      mealId,
      title: meal.title,
      type: meal.type || 'home',
      cookTime: meal.cookTime || '15 min',
      cost: meal.cost || '$2.50',
      costNumeric: Number(meal.costNumeric) || 2.5,
      imageUrl: meal.imageUrl || '',
      recipeSteps: Array.isArray(meal.recipeSteps) ? meal.recipeSteps : [],
      ingredients: Array.isArray(meal.ingredients) ? meal.ingredients : undefined,
      savedAt: new Date().toISOString(),
    },
    ...snap.savedMeals.filter(
      (m) => m.mealId !== mealId && m.title.toLowerCase() !== meal.title.toLowerCase()
    ),
  ];
  return snap.savedMeals[0];
}

export function deleteFallbackSavedMeal(
  user: SessionUser | null,
  guestId: string,
  id: string
) {
  const snap = getOrInitFallbackSnapshot(user, guestId);
  snap.savedMeals = snap.savedMeals.filter((m) => m.id !== id && m.mealId !== id);
}

export function getFallbackDecisions(user: SessionUser | null, guestId: string) {
  return getOrInitFallbackSnapshot(user, guestId).decisions;
}

export function recordFallbackDecision(
  user: SessionUser | null,
  guestId: string,
  input: { dishId?: string; dishTitle?: string; action?: string; mealCost?: number; passReason?: string }
) {
  const snap = getOrInitFallbackSnapshot(user, guestId);
  const entry: DecisionRecord = {
    id: `dec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dishId: input.dishId || 'dish-unknown',
    dishTitle: input.dishTitle || 'Unknown Dish',
    action: input.action || 'cooked',
    mealCost: Number(input.mealCost) || 0,
    passReason: input.passReason || null,
    createdAt: new Date().toISOString(),
  };
  snap.decisions = [entry, ...snap.decisions].slice(0, 80);
  return entry;
}

export function getLocalFallbackSnapshots(): KitchenStateSnapshot[] {
  return Array.from(getFallbackMap().values());
}
