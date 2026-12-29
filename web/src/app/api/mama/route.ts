import { NextRequest, NextResponse } from 'next/server';
import { resolveCanonicalItemKey } from '@/lib/marketPrices';
import {
  buildThreeDayPantryPlan,
  detectLowPantryItems,
} from '@/lib/pantryPlanner';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import { BACKEND_URL, getActorContext } from '@/lib/server/mamaBackend';
import {
  findMealById,
  getAllCatalogMeals,
  getGoalLabel,
  isGoalId,
} from '@/lib/server/catalog';
import {
  loadActorKitchenState,
  patchActorKitchenState,
} from '@/lib/server/kitchenStateStore';
import { callServerOpenRouterJson } from '@/lib/server/openrouter';
import type {
  GoalId,
  MamaClientAction,
  MealItem,
  PantryItemRecord,
  PlannedMeal,
  PlateLog,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

interface MamaClientKitchenContext {
  pantry?: PantryItemRecord[];
  keptPlans?: Array<{ dateKey: string; title: string; mode?: 'home' | 'outside' }>;
  eatenMeals?: Array<{ dateKey: string; dishName: string; source?: 'home' | 'outside' }>;
  savedTitles?: string[];
  tastes?: {
    cuisineAnchor?: string;
    cookingGear?: string;
    timeLimitMinutes?: number;
    dietaryRestrictions?: string[];
    favoriteStaples?: string[];
    neverShowDishes?: string[];
  };
}

function sanitizeQuickReplies(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    let text = '';
    if (typeof item === 'string') {
      text = item.trim();
    } else if (item && typeof item === 'object') {
      const candidate =
        (item as Record<string, unknown>).text ??
        (item as Record<string, unknown>).label ??
        (item as Record<string, unknown>).reply;
      if (typeof candidate === 'string') text = candidate.trim();
    }
    if (!text || text.length > 56) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= 3) break;
  }
  return out.length > 0 ? out : fallback;
}

function sanitizeActions(raw: unknown, fallback: MamaClientAction[]): MamaClientAction[] {
  if (!Array.isArray(raw)) return fallback;
  const out: MamaClientAction[] = [];
  for (const item of raw) {
    if (!item) continue;
    const type =
      typeof item === 'string'
        ? item.trim().toUpperCase()
        : typeof item === 'object' && typeof (item as Record<string, unknown>).type === 'string'
        ? String((item as Record<string, unknown>).type).trim().toUpperCase()
        : '';

    if (
      type === 'SWIPE_NEXT' ||
      type === 'SWIPE_PREV' ||
      type === 'DROP_DISH' ||
      type === 'OPEN_RECIPE' ||
      type === 'SAVE_DISH' ||
      type === 'LOG_ATE_DISH' ||
      type === 'OPEN_PLANNER' ||
      type === 'PICK_RANDOM'
    ) {
      out.push({ type });
    } else if (type === 'SET_GOAL' && typeof item === 'object') {
      const g = (item as Record<string, unknown>).goal;
      if (typeof g === 'string' && isGoalId(g)) {
        out.push({ type: 'SET_GOAL', goal: g });
      }
    } else if (type === 'STEER_FEED' && typeof item === 'object') {
      const q =
        (item as Record<string, unknown>).query ??
        (item as Record<string, unknown>).focusQuery;
      if (typeof q === 'string' && q.trim()) {
        out.push({ type: 'STEER_FEED', query: q.trim().slice(0, 48) });
      }
    }
    if (out.length >= 2) break;
  }
  return out;
}

function coerceSpokenReply(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object') {
    const inner =
      (raw as Record<string, unknown>).text ??
      (raw as Record<string, unknown>).message ??
      (raw as Record<string, unknown>).reply;
    if (typeof inner === 'string' && inner.trim()) return inner.trim();
  }
  return null;
}

function analyzeDishAgainstPantry(
  ingredients: [string, string][],
  pantry: PantryItemRecord[]
): { have: string[]; missing: string[] } {
  const pantryByKey = new Map<string, PantryItemRecord>();
  for (const p of pantry) {
    if (!p?.name?.trim()) continue;
    const k = resolveCanonicalItemKey(p.name);
    if (k && !pantryByKey.has(k)) pantryByKey.set(k, p);
  }

  const have: string[] = [];
  const missing: string[] = [];
  for (const [rawName, rawAmt] of ingredients) {
    const clean = (rawName || '').trim();
    if (!clean || /^(?:water|salt|sea salt|black pepper|oil|cooking oil|vegetable oil)$/i.test(clean)) {
      continue;
    }
    const parts = clean
      .split(/\s*(?:&|\+|\/|,|\band\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    let matchedAny = false;
    for (const part of parts.length ? parts : [clean]) {
      const k = resolveCanonicalItemKey(part);
      const hit = pantryByKey.get(k);
      if (hit) {
        have.push(hit.quantity ? `${hit.name} (${hit.quantity})` : hit.name);
        matchedAny = true;
      }
    }
    if (!matchedAny) {
      missing.push(rawAmt ? `${clean} (${rawAmt})` : clean);
    }
  }

  return {
    have: Array.from(new Set(have)),
    missing: Array.from(new Set(missing)),
  };
}

function extractExplicitUserNote(message: string): { kind: string; text: string } | null {
  const trimmed = message.trim();
  if (
    /\b(i hate|i don't eat|i do not eat|i'm allergic to|i am allergic to|never show me|i avoid|i love cooking with)\b/i.test(
      trimmed
    ) &&
    trimmed.length <= 160
  ) {
    return { kind: 'taste_note', text: `User note: ${trimmed}` };
  }
  return null;
}

function detectLocalIntent(opts: {
  lower: string;
  goalName: string;
  mealTitle: string | null;
  dishIngredients: [string, string][];
  pantry: PantryItemRecord[];
  haveForDish: string[];
  missingForDish: string[];
  lowStockLabels: string[];
  keptCalendarSummary: string;
  eatenSummary: string;
  savedSummary: string;
  tastesSummary: string;
  planPreviewSummary: string;
}): { reply: string; actions: MamaClientAction[]; quickReplies: string[]; showPlanCards?: boolean } {
  const {
    lower,
    goalName,
    mealTitle,
    dishIngredients,
    pantry,
    haveForDish,
    missingForDish,
    lowStockLabels,
    keptCalendarSummary,
    eatenSummary,
    savedSummary,
    planPreviewSummary,
  } = opts;

  const actions: MamaClientAction[] = [];
  const defaultChips = [
    'Can I make this?',
    'Swap missing item',
    '3-day plan',
  ];

  // 1. Visual-only video frame / timestamp questions -> honest uncertainty (no frame extraction!)
  if (
    /\b(in the video|at \d+:\d+|what brand|which pan|what bottle|in that clip|creator wearing|color of the pan|frame)\b/.test(
      lower
    )
  ) {
    return {
      reply:
        "I'm not sure about visual details inside the video clip because I don't read video frames — I only see the dish caption, recipe notes, and your kitchen list.",
      actions,
      quickReplies: defaultChips,
    };
  }

  // 2. Medical / allergy certainty or exact lab calorie claims -> honest uncertainty
  if (/\b(exact calories|medical|cure|guaranteed allergen|cross[- ]contamination)\b/.test(lower)) {
    return {
      reply:
        "I'm not sure enough to guarantee exact clinical or allergen numbers from a short recipe — check your ingredient labels directly to be safe.",
      actions,
      quickReplies: defaultChips,
    };
  }

  // 3. Direct UI navigation commands
  if (/\b(next|skip|another dish|scroll)\b/.test(lower) && !/\bplan\b/.test(lower)) {
    actions.push({ type: 'SWIPE_NEXT' });
    return { reply: 'Moving to the next dish.', actions, quickReplies: defaultChips };
  }
  if (/\b(previous|go back|last dish)\b/.test(lower)) {
    actions.push({ type: 'SWIPE_PREV' });
    return { reply: 'Going back one dish.', actions, quickReplies: defaultChips };
  }
  if (/\b(drop|hide|remove this dish)\b/.test(lower)) {
    actions.push({ type: 'DROP_DISH' });
    return {
      reply: mealTitle ? `Hiding ${mealTitle} from your feed.` : 'Hiding this dish.',
      actions,
      quickReplies: defaultChips,
    };
  }
  if (/\b(open recipe|show recipe|cooking steps|how do i cook this|how is it cooked)\b/.test(lower)) {
    actions.push({ type: 'OPEN_RECIPE' });
    return {
      reply: mealTitle
        ? `Opening the steps and ingredients for ${mealTitle}.`
        : 'Opening the recipe steps.',
      actions,
      quickReplies: ['Swap missing item', '3-day plan'],
    };
  }
  if (/\b(save this|bookmark)\b/.test(lower) && !/\bwhat did i save|saved meals\b/.test(lower)) {
    actions.push({ type: 'SAVE_DISH' });
    return {
      reply: mealTitle ? `Bookmarked ${mealTitle}.` : 'Bookmarked for later.',
      actions,
      quickReplies: defaultChips,
    };
  }
  if (/\b(i ate this|ate this|just ate this|log this meal)\b/.test(lower)) {
    actions.push({ type: 'LOG_ATE_DISH' });
    return {
      reply: mealTitle
        ? `Logged ${mealTitle} to your calendar and updated your pantry.`
        : 'Logged this meal to your calendar and updated your pantry.',
      actions,
      quickReplies: ['3-day plan', "What's left in my pantry?"],
    };
  }

  // 4. Planning / 3-day plan questions -> ONE short line + visual cards inside chat (no written list!)
  if (
    /\b(3[- ]day plan|three[- ]day plan|plan my|what should i cook tomorrow|next 3 days|meal plan)\b/.test(
      lower
    )
  ) {
    return {
      reply:
        lowStockLabels.length > 0
          ? "Here's your 3-day plan from your pantry:"
          : "Here's your 3-day plan — tap Keep or Another:",
      actions,
      quickReplies: ["What's left in my pantry?", 'Swap missing item'],
      showPlanCards: true,
    };
  }

  // 5. "Do I have <item>?" check -> honest when unlisted!
  const doIHaveMatch = lower.match(/\b(?:do i have|still have|got any|how much|how many)\s+([a-z\s]{3,24})\??/);
  if (doIHaveMatch && !/\bpantry\b/.test(doIHaveMatch[1])) {
    const targetWord = doIHaveMatch[1].trim();
    const targetKey = resolveCanonicalItemKey(targetWord);
    const hit = pantry.find(
      (p) =>
        resolveCanonicalItemKey(p.name) === targetKey ||
        p.name.toLowerCase().includes(targetWord)
    );
    if (hit) {
      return {
        reply: `Your pantry lists ${hit.name}${hit.quantity ? ` at ${hit.quantity}` : ''}. If you used some without logging, tap Pantry to adjust it.`,
        actions,
        quickReplies: defaultChips,
      };
    }
    return {
      reply: `${targetWord} isn't listed in your pantry right now, so I'm not sure if you have any left at home.`,
      actions,
      quickReplies: ['Can I make this?', 'Swap missing item', '3-day plan'],
    };
  }

  // 6. What did I eat / Calendar / Saved / Pantry questions
  if (/\b(what did i eat|what have i eaten|ate today|eaten today)\b/.test(lower)) {
    return {
      reply: eatenSummary
        ? `You logged: ${eatenSummary}.`
        : "You haven't logged any eaten meals yet today — tap Ate on any dish you cook or eat.",
      actions,
      quickReplies: ["What's left in my pantry?", '3-day plan'],
    };
  }
  if (/\b(calendar|planned|what is on my plan)\b/.test(lower)) {
    return {
      reply: keptCalendarSummary
        ? `Confirmed on your calendar: ${keptCalendarSummary}.`
        : 'Nothing confirmed on your calendar yet — open Calendar to review my 3-day suggestions and tap Keep.',
      actions,
      quickReplies: ['3-day plan', 'Can I make this?'],
    };
  }
  if (/\b(saved meals|bookmarked|my bookmarks|what did i save)\b/.test(lower)) {
    return {
      reply: savedSummary
        ? `Your bookmarked dishes: ${savedSummary}.`
        : 'You have no bookmarked dishes yet — tap Save on any video to bookmark it.',
      actions,
      quickReplies: defaultChips,
    };
  }
  if (/\b(pantry|what's left|what is left|ingredients left|running low)\b/.test(lower)) {
    if (pantry.length === 0) {
      return {
        reply: "Your pantry list is empty right now, so I'm not sure what's in your kitchen until you scan or add items.",
        actions,
        quickReplies: ['3-day plan', 'Pick one for me'],
      };
    }
    const itemsStr = pantry
      .slice(0, 8)
      .map((p) => (p.quantity ? `${p.name} (${p.quantity})` : p.name))
      .join(', ');
    const lowTail = lowStockLabels.length
      ? ` Running low: ${lowStockLabels.join(', ')}.`
      : '';
    return {
      reply: `In your pantry: ${itemsStr}.${lowTail}`,
      actions,
      quickReplies: ['3-day plan', 'Can I make this?'],
    };
  }

  // 7. "Can I make this?" / suitability check against pantry
  if (/\b(can i make|do i have enough|suits me|fit my pantry|what am i missing)\b/.test(lower)) {
    if (!mealTitle) {
      return {
        reply: "I'm not sure which dish you mean — scroll onto a dish card and ask me again.",
        actions,
        quickReplies: ['3-day plan'],
      };
    }
    if (pantry.length === 0) {
      return {
        reply: `I have the recipe for ${mealTitle}, but your pantry list is empty so I'm not sure what you already have at home.`,
        actions,
        quickReplies: ['Swap missing item', 'Open recipe'],
      };
    }
    if (missingForDish.length === 0 && haveForDish.length > 0) {
      return {
        reply: `Yes — you have ${haveForDish.slice(0, 4).join(', ')} on hand for ${mealTitle}.`,
        actions,
        quickReplies: ['Open recipe', '3-day plan'],
      };
    }
    if (haveForDish.length > 0) {
      return {
        reply: `You have ${haveForDish.slice(0, 3).join(', ')}, and you're only missing ${missingForDish.slice(0, 3).join(', ')} — ask me for a swap if you want to use what's already there.`,
        actions,
        quickReplies: ['Swap missing item', 'Open recipe'],
      };
    }
    return {
      reply: `None of the main ingredients for ${mealTitle} (${dishIngredients
        .slice(0, 3)
        .map((i) => i[0])
        .join(', ')}) match your current pantry list.`,
      actions,
      quickReplies: ['Swap missing item', '3-day plan'],
    };
  }

  // 8. Ingredient swaps — grounded in the user's ACTUAL pantry first!
  if (/\b(swap|instead of|replace|substitute|missing|don't have|out of)\b/.test(lower)) {
    const pantryOptions = pantry
      .slice(0, 4)
      .map((p) => (p.quantity ? `${p.name} (${p.quantity})` : p.name));
    const targetMissing =
      missingForDish[0]?.split(' (')[0] || dishIngredients[0]?.[0] || 'that ingredient';

    if (pantryOptions.length > 0) {
      return {
        reply: `Missing ${targetMissing}? Use ${pantryOptions.slice(0, 2).join(' or ')} from your pantry instead and keep the same seasoning base.`,
        actions,
        quickReplies: ['Open recipe', 'Can I make this?', '3-day plan'],
      };
    }
    return {
      reply: `If you're out of ${targetMissing}, swap in eggs, fish, beans, or chicken — tell me what's in your kitchen if you want an exact match.`,
      actions,
      quickReplies: ['Open recipe', '3-day plan'],
    };
  }

  // 9. Ordering out smart (never shame food delivery!)
  if (/\b(order this smart|order smart|delivery|eating out|order out)\b/.test(lower)) {
    return {
      reply: mealTitle
        ? `Ordering ${mealTitle} out? Ask for grilled protein with heavy oil or sauce light on the side — counts cleanly toward ${goalName}.`
        : `Ordering out tonight? Grilled chicken, fish, or egg bowls with greens keep ${goalName} steady with zero kitchen cleanup.`,
      actions,
      quickReplies: ['3-day plan', 'Swap missing item'],
    };
  }

  if (/\b(pick|roll|decide for me|surprise)\b/.test(lower)) {
    actions.push({ type: 'PICK_RANDOM' });
    return { reply: 'Rolling a pick from your feed now.', actions, quickReplies: defaultChips };
  }

  return {
    reply: mealTitle
      ? haveForDish.length > 0
        ? `${mealTitle} uses your ${haveForDish.slice(0, 2).join(' and ')}${
            missingForDish.length > 0 ? ` (missing ${missingForDish[0].split(' (')[0]})` : ''
          }. Want a swap or your 3-day plan?`
        : `Watching ${mealTitle}. Ask me for a pantry swap, whether it fits what you have, or your 3-day plan.`
      : 'Ask me about the dish on screen, an ingredient swap from your pantry, or your 3-day plan.',
    actions,
    quickReplies: defaultChips,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      message?: string;
      goal?: string;
      dishId?: string;
      dishTitle?: string;
      dishCaption?: string;
      dishTimeMinutes?: number;
      dishIngredients?: [string, string][];
      dishSteps?: string[];
      streak?: number;
      todayPct?: number;
      history?: Array<{ role?: string; text?: string }>;
      clientContext?: MamaClientKitchenContext;
      videoFrames?: unknown;
    };

    // Strict Policy Guard: No frame extraction from TikTok videos
    if (body.videoFrames && !WEB_AI_CONFIG.allowTikTokFrameExtraction) {
      return NextResponse.json(
        {
          error:
            'TikTok frame extraction is disabled; pass caption, ingredients, pantry, calendar, and memory only.',
        },
        { status: 400 }
      );
    }

    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 280) : '';
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const ctx = await getActorContext();
    const persisted = await loadActorKitchenState(ctx).catch(() => null);

    // Optional goal — free plan stays on 'balanced'; Pro unlocks specialized goals
    const rawGoal = body.goal || persisted?.actor?.bodyGoal;
    const requestedGoal: GoalId = isGoalId(rawGoal) ? rawGoal : 'balanced';
    const goal: GoalId = persisted?.actor?.isPro ? requestedGoal : 'balanced';
    const goalName = getGoalLabel(goal);

    // Resolve dish on screen from live client payload FIRST (works for AI & budget meals too), then catalog
    const catalogEntry = typeof body.dishId === 'string' ? findMealById(body.dishId) : null;
    const catalogMeal = catalogEntry?.meal || null;
    const mealTitle =
      (typeof body.dishTitle === 'string' && body.dishTitle.trim()) ||
      catalogMeal?.title ||
      null;
    const dishIngredients: [string, string][] =
      Array.isArray(body.dishIngredients) && body.dishIngredients.length > 0
        ? body.dishIngredients
        : catalogMeal?.ingredients || [];
    const dishSteps: string[] =
      Array.isArray(body.dishSteps) && body.dishSteps.length > 0
        ? body.dishSteps
        : catalogMeal?.steps || [];
    const dishTime =
      typeof body.dishTimeMinutes === 'number' && body.dishTimeMinutes > 0
        ? body.dishTimeMinutes
        : catalogMeal?.time || null;
    const captionNote =
      typeof body.dishCaption === 'string' && body.dishCaption.trim()
        ? body.dishCaption.trim().slice(0, 180)
        : catalogMeal?.tag || '';

    // Merge live client context (instant 0ms after "Ate" / edits) with persisted kitchen state
    const cc = body.clientContext;
    const livePantry: PantryItemRecord[] =
      Array.isArray(cc?.pantry)
        ? cc.pantry
        : persisted?.pantry || [];

    const lowWarnings = detectLowPantryItems(livePantry);
    const lowStockLabels = lowWarnings.map((w) => w.label);
    const { have: haveForDish, missing: missingForDish } = analyzeDishAgainstPantry(
      dishIngredients,
      livePantry
    );

    const pantrySummary = livePantry.length
      ? livePantry
          .slice(0, 16)
          .map((p) => (p.quantity ? `${p.name} (${p.quantity})` : p.name))
          .join(', ')
      : '';

    const persistedCooked = (persisted?.calendar || []).filter(
      (c) => c.status === 'cooked' || c.status === 'ordered'
    );
    const clientEaten = Array.isArray(cc?.eatenMeals) ? cc.eatenMeals : [];
    const eatenSeen = new Set<string>();
    const eatenMerged: PlateLog[] = [];
    for (const e of [
      ...clientEaten.map((x, idx) => ({
        id: `ce_${idx}`,
        dishName: x.dishName,
        verdictTag: 'Logged',
        goalDelta: 34,
        dateKey: x.dateKey,
        source: x.source || 'home',
      })),
      ...persistedCooked.map((c) => ({
        id: c.id,
        dishName: c.dishTitle,
        verdictTag: c.verdictTag || 'Logged',
        goalDelta: c.goalDelta || 34,
        dateKey: c.dateKey,
        source: c.source,
      })),
    ]) {
      const k = `${e.dateKey}::${e.dishName.trim().toLowerCase()}`;
      if (!e.dishName || eatenSeen.has(k)) continue;
      eatenSeen.add(k);
      eatenMerged.push(e);
    }

    const eatenSummary = eatenMerged
      .slice(0, 6)
      .map((e) => `${e.dishName} (${e.dateKey}, ${e.source === 'outside' ? 'ordered out' : 'home'})`)
      .join(', ');

    const persistedPlanned = (persisted?.calendar || []).filter((c) => c.status === 'planned');
    const clientPlanned = Array.isArray(cc?.keptPlans) ? cc.keptPlans : [];
    const planSeen = new Set<string>();
    const keptPlansMerged: PlannedMeal[] = [];
    for (const p of [
      ...clientPlanned.map((x, idx) => ({
        id: `cp_${idx}`,
        dateKey: x.dateKey,
        mealId: `cp_${idx}`,
        title: x.title,
        mode: x.mode || ('home' as const),
        timeMinutes: 15,
        ingredients: [] as [string, string][],
        addedAt: Date.now(),
      })),
      ...persistedPlanned.map((c) => ({
        id: c.id,
        dateKey: c.dateKey,
        mealId: c.mealId || c.id,
        title: c.dishTitle,
        mode: c.source,
        timeMinutes: c.cookTimeMinutes || 15,
        ingredients: Array.isArray(c.ingredients) ? c.ingredients : [],
        addedAt: Date.now(),
      })),
    ]) {
      const k = `${p.dateKey}::${p.title.trim().toLowerCase()}`;
      if (!p.title || planSeen.has(k)) continue;
      planSeen.add(k);
      keptPlansMerged.push(p);
    }

    const keptCalendarSummary = keptPlansMerged
      .slice(0, 5)
      .map((p) => `${p.dateKey}: ${p.title}`)
      .join(', ');

    const savedTitles = Array.from(
      new Set([
        ...(Array.isArray(cc?.savedTitles) ? cc.savedTitles : []),
        ...(persisted?.savedMeals || []).map((s) => s.title),
      ])
    ).filter(Boolean);
    const savedSummary = savedTitles.slice(0, 8).join(', ');

    const tp = persisted?.tasteProfile;
    const tastes = cc?.tastes;
    const tasteParts: string[] = [];
    const gear = tastes?.cookingGear || tp?.cookingGear;
    const maxMins = tastes?.timeLimitMinutes || tp?.timeLimitMinutes;
    const cuisine = tastes?.cuisineAnchor || tp?.cuisineAnchor;
    const diet = tastes?.dietaryRestrictions?.length
      ? tastes.dietaryRestrictions
      : tp?.dietaryRestrictions || [];
    const disliked = tastes?.neverShowDishes || [];
    if (cuisine) tasteParts.push(`style=${cuisine}`);
    if (gear) tasteParts.push(`gear=${gear}`);
    if (maxMins) tasteParts.push(`maxTime=${maxMins}m`);
    if (diet.length) tasteParts.push(`diet=${diet.join('/')}`);
    if (disliked.length) tasteParts.push(`dislikes=${disliked.slice(0, 5).join(', ')}`);
    const tastesSummary = tasteParts.join(', ');

    const memorySummary = (persisted?.memories || [])
      .slice(0, 6)
      .map((m) => m.text)
      .join(' | ');

    // Compute live 3-day pantry plan preview so Mama's chat matches Step 6 planner 1-for-1
    const allCatalogPool: MealItem[] = getAllCatalogMeals().map((e) => e.meal);
    const threeDayPlan = buildThreeDayPantryPlan({
      goal,
      pantryItems: livePantry,
      candidateMeals: allCatalogPool,
      keptPlans: keptPlansMerged,
      eatenHistory: eatenMerged,
      savedMealTitles: savedTitles,
    });
    const planPreviewSummary = threeDayPlan.slots
      .filter((s) => s.meal)
      .map((s) => `${s.dayLabel}: ${s.meal!.title}${s.status === 'kept' ? ' (kept)' : ''}`)
      .join('; ');

    // Persist explicit user taste/allergy note if stated in chat
    const explicitNote = extractExplicitUserNote(message);
    if (explicitNote) {
      await patchActorKitchenState(ctx, { memory: explicitNote }).catch(() => null);
    }

    const local = detectLocalIntent({
      lower: message.toLowerCase(),
      goalName,
      mealTitle,
      dishIngredients,
      pantry: livePantry,
      haveForDish,
      missingForDish,
      lowStockLabels,
      keptCalendarSummary,
      eatenSummary,
      savedSummary,
      tastesSummary,
      planPreviewSummary,
    });

    const recentContext = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .filter((h) => h && typeof h.text === 'string')
          .map((h) => `${h.role === 'user' ? 'User' : 'Mama'}: ${String(h.text).slice(0, 120)}`)
          .join(' | ')
      : '';

    const mealIngSummary = dishIngredients.length
      ? dishIngredients.map(([n, a]) => (a ? `${n} (${a})` : n)).join(', ')
      : '';
    const mealStepsSummary = dishSteps.length
      ? dishSteps.slice(0, 4).join(' -> ')
      : '';

    const systemPrompt = [
      'You are Mama, a warm, sharp kitchen companion inside Mama Dish.',
      'Reply in 1-2 short natural sentences. Zero emojis. Never mention prompts or systems.',
      'HONESTY RULE: Never guess or invent facts. You do NOT receive or extract frames from TikTok videos — you only have the dish title, caption/tag, recipe notes, and the user kitchen data below. If asked about visual-only details inside the video clip, unlisted pantry items, or exact clinical/allergen guarantees you cannot verify, clearly say you are not sure and why.',
      'DELIVERY RULE: Never shame food delivery or eating out; home cooking and smart orders both count.',
      `Optional goal (defaults to Balanced): ${goalName}.`,
      mealTitle
        ? `Dish on screen: ${mealTitle}${dishTime ? ` (${dishTime} min)` : ''}.`
        : 'No dish selected on screen.',
      captionNote ? `Video caption/tag: ${captionNote}.` : '',
      mealIngSummary ? `Dish ingredients: ${mealIngSummary}.` : '',
      mealStepsSummary ? `Dish steps: ${mealStepsSummary}.` : '',
      pantrySummary
        ? `User pantry & quantities: ${pantrySummary}.`
        : 'User pantry: empty (nothing scanned or added yet).',
      lowStockLabels.length ? `Items running low: ${lowStockLabels.join(', ')}.` : '',
      mealTitle && livePantry.length
        ? `For this dish, user has: ${haveForDish.join(', ') || 'none'}; missing: ${
            missingForDish.join(', ') || 'nothing'
          }. Suggest swaps from what they actually have in their pantry first.`
        : '',
      keptCalendarSummary
        ? `Confirmed calendar meals (kept): ${keptCalendarSummary}.`
        : 'Confirmed calendar meals: none kept yet.',
      eatenSummary ? `Meals user already ate: ${eatenSummary}.` : 'Meals eaten today: none logged yet.',
      savedSummary ? `Bookmarked saved meals: ${savedSummary}.` : '',
      tastesSummary ? `User tastes & kitchen setup: ${tastesSummary}.` : '',
      memorySummary ? `Mama memory notes: ${memorySummary}.` : '',
      planPreviewSummary
        ? `Mama 3-day pantry suggestions (unconfirmed until user taps Keep): ${planPreviewSummary}.`
        : '',
      recentContext ? `Recent chat: ${recentContext}` : '',
      'Allowed JSON "actions" (only include if user asked to navigate/log): [{"type":"SWIPE_NEXT"},{"type":"DROP_DISH"},{"type":"OPEN_RECIPE"},{"type":"SAVE_DISH"},{"type":"LOG_ATE_DISH"},{"type":"PICK_RANDOM"}].',
      'PLAN CARD RULE: When the user asks for a 3-day plan, meal plan, or what to cook over the next few days, reply with ONE short line only (no written list of dish names) and set "showPlanCards": true so the app renders visual food cards right beneath your message.',
      'Optional JSON "memoryNote": short string ONLY if the user just told you a lasting personal preference, dislike, or allergy.',
      '"quickReplies" MUST be 2-3 short plain strings.',
      'Return strict JSON: {"spokenReply":"...","actions":[],"showPlanCards":false,"quickReplies":["Can I make this?","Swap missing item","3-day plan"]}.',
    ]
      .filter(Boolean)
      .join(' ');

    // Short-circuit: planning queries ALWAYS return one short line + visual cards (never a written list)
    if (local.showPlanCards) {
      return NextResponse.json({
        reply: local.reply,
        actions: [],
        quickReplies: local.quickReplies,
        showPlanCards: true,
      });
    }

    // 1. Try Render backend /api/mama/turn
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const upstream = await fetch(`${BACKEND_URL}/api/mama/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt,
          userPrompt: message,
          maxTokens: 240,
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (upstream.ok) {
        const json = (await upstream.json()) as {
          result?: Record<string, unknown>;
        };
        const spoken = coerceSpokenReply(json?.result?.spokenReply ?? json?.result?.reply);
        if (spoken) {
          const llmNote =
            typeof json?.result?.memoryNote === 'string'
              ? json.result.memoryNote.trim().slice(0, 200)
              : '';
          if (llmNote) {
            await patchActorKitchenState(ctx, {
              memory: { kind: 'mama_learned', text: llmNote },
            }).catch(() => null);
          }
          return NextResponse.json({
            reply: spoken,
            actions: sanitizeActions(json?.result?.actions, local.actions),
            quickReplies: sanitizeQuickReplies(json?.result?.quickReplies, local.quickReplies),
            showPlanCards: Boolean(json?.result?.showPlanCards),
          });
        }
      }
    } catch {
      // Fallback below
    }

    // 2. Try server-only OPENROUTER_API_KEY
    const directTurn = await callServerOpenRouterJson<Record<string, unknown>>({
      systemPrompt,
      userPrompt: message,
      maxTokens: 240,
    });
    const directSpoken = coerceSpokenReply(directTurn?.spokenReply ?? directTurn?.reply);
    if (directSpoken) {
      const llmNote =
        typeof directTurn?.memoryNote === 'string'
          ? directTurn.memoryNote.trim().slice(0, 200)
          : '';
      if (llmNote) {
        await patchActorKitchenState(ctx, {
          memory: { kind: 'mama_learned', text: llmNote },
        }).catch(() => null);
      }
      return NextResponse.json({
        reply: directSpoken,
        actions: sanitizeActions(directTurn?.actions, local.actions),
        quickReplies: sanitizeQuickReplies(directTurn?.quickReplies, local.quickReplies),
        showPlanCards: Boolean(directTurn?.showPlanCards),
      });
    }

    return NextResponse.json(local);
  } catch {
    return NextResponse.json({
      reply: 'Ask me again in a second — I lost my train of thought.',
      actions: [],
      quickReplies: ['Can I make this?', 'Swap missing item', '3-day plan'],
    });
  }
}
