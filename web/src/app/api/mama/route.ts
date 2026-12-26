import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import { BACKEND_URL, getActorContext } from '@/lib/server/mamaBackend';
import { findMealById, getGoalLabel, isGoalId } from '@/lib/server/catalog';
import { loadActorKitchenState } from '@/lib/server/kitchenStateStore';
import { callServerOpenRouterJson } from '@/lib/server/openrouter';
import type { GoalId, MamaClientAction } from '@/lib/types';

export const dynamic = 'force-dynamic';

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
    if (!text || text.length > 60) continue;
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

function detectLocalIntent(
  lower: string,
  goalName: string,
  mealTitle: string | null,
  firstIng: string | null,
  todayPct: number,
  streak: number
): { reply: string; actions: MamaClientAction[]; quickReplies: string[] } {
  const actions: MamaClientAction[] = [];
  const quickReplies = [
    'Order this smart',
    'Swap missing item',
    '12-min meal with my staples',
  ];

  if (/\b(next|skip|another|scroll)\b/.test(lower)) {
    actions.push({ type: 'SWIPE_NEXT' });
    return { reply: 'Moving you to the next plate.', actions, quickReplies };
  }
  if (/\b(previous|back|last one)\b/.test(lower)) {
    actions.push({ type: 'SWIPE_PREV' });
    return { reply: 'Going back one plate.', actions, quickReplies };
  }
  if (/\b(drop|hide|dislike|hate|remove this)\b/.test(lower)) {
    actions.push({ type: 'DROP_DISH' });
    return {
      reply: mealTitle
        ? `Got it — hiding ${mealTitle} from your feed.`
        : 'Dropping this plate from your feed.',
      actions,
      quickReplies,
    };
  }
  if (/\b(open recipe|show recipe|ingredients|how to cook|steps)\b/.test(lower)) {
    actions.push({ type: 'OPEN_RECIPE' });
    return {
      reply: mealTitle ? `Opening the recipe for ${mealTitle}.` : 'Opening the recipe drawer.',
      actions,
      quickReplies,
    };
  }
  if (/\b(save this|bookmark|save dish)\b/.test(lower)) {
    actions.push({ type: 'SAVE_DISH' });
    return {
      reply: mealTitle ? `Saved ${mealTitle} to your collection.` : 'Saved this plate for you.',
      actions,
      quickReplies,
    };
  }
  if (/\b(pick|roll|decide for me|surprise)\b/.test(lower)) {
    actions.push({ type: 'PICK_RANDOM' });
    return { reply: 'Rolling the dice for you right now.', actions, quickReplies };
  }
  if (/\b(clear skin|skin)\b/.test(lower) && /\b(switch|goal|want)\b/.test(lower)) {
    actions.push({ type: 'SET_GOAL', goal: 'clear_skin' });
    return { reply: 'Switched your feed to Clear Skin.', actions, quickReplies };
  }
  if (/\b(slim|lose weight|debloat)\b/.test(lower) && /\b(switch|goal|want)\b/.test(lower)) {
    actions.push({ type: 'SET_GOAL', goal: 'reduce_weight' });
    return { reply: 'Switched your feed to Slim & Debloat.', actions, quickReplies };
  }
  if (/\b(muscle|gym|protein)\b/.test(lower) && /\b(switch|goal|want)\b/.test(lower)) {
    actions.push({ type: 'SET_GOAL', goal: 'muscle_gym' });
    return { reply: 'Switched your feed to Gym Muscle.', actions, quickReplies };
  }

  if (lower.includes('swap') && firstIng) {
    return {
      reply: `No ${firstIng}? Swap it for boiled eggs, grilled fish, tofu, or skinless chicken — still fits ${goalName}.`,
      actions,
      quickReplies: ['Open recipe', 'Order this smart', 'Pick another dish'],
    };
  }
  if (
    lower.includes('order this smart') ||
    lower.includes('order smart') ||
    lower.includes('delivery') ||
    lower.includes('eating out') ||
    lower.includes('smart order')
  ) {
    return {
      reply: mealTitle
        ? `Ordering ${mealTitle} out? Ask for grilled protein with heavy sauce or oil light on the side and pair with water — hits ${goalName} cleanly.`
        : `Ordering delivery tonight? Pick grilled chicken, fish, or egg bowls with extra greens and sauce on the side to keep ${goalName} climbing.`,
      actions,
      quickReplies: ['Open recipe', 'Pick one for me', 'My weekly score'],
    };
  }
  if (
    lower.includes('streak') ||
    lower.includes('progress') ||
    lower.includes('weekly score') ||
    lower.includes('score')
  ) {
    return {
      reply: `You are at ${todayPct}% today with a ${streak}-day streak on ${goalName} (plus 1 weekly Streak Shield active). Both home meals and smart orders count.`,
      actions,
      quickReplies,
    };
  }

  const foodMatch = lower.match(
    /\b(rice|chicken|fish|salmon|egg|eggs|plantain|pasta|noodles|soup|oats|beef|steak|avocado)\b/
  );
  if (foodMatch && /\b(have|want|craving|with|cook|show)\b/.test(lower)) {
    actions.push({ type: 'STEER_FEED', query: foodMatch[1] });
    return {
      reply: `Pulling plates with ${foodMatch[1]} to the top for ${goalName}.`,
      actions,
      quickReplies,
    };
  }

  return {
    reply: mealTitle
      ? `${mealTitle} fits ${goalName} cleanly — keep oil light and pair with water.`
      : `Staying steady on ${goalName} today — ask for a swap, say "pick for me", or open any recipe.`,
    actions,
    quickReplies,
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
      streak?: number;
      todayPct?: number;
      history?: Array<{ role?: string; text?: string }>;
      videoFrames?: unknown;
    };

    if (body.videoFrames && !WEB_AI_CONFIG.allowTikTokFrameExtraction) {
      return NextResponse.json(
        { error: 'TikTok frame extraction is disabled; pass caption, ingredients, pantry, calendar, and memory only.' },
        { status: 400 }
      );
    }

    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 280) : '';
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const goal: GoalId = isGoalId(body.goal) ? body.goal : 'balanced';
    const goalName = getGoalLabel(goal);
    const mealEntry = typeof body.dishId === 'string' ? findMealById(body.dishId) : null;
    const meal = mealEntry?.meal || null;
    const mealTitle = meal?.title || (typeof body.dishTitle === 'string' ? body.dishTitle : null);
    const firstIng = meal?.ingredients?.[0]?.[0]?.toLowerCase() || null;
    const streak =
      typeof body.streak === 'number' && Number.isFinite(body.streak)
        ? Math.max(0, Math.floor(body.streak))
        : 0;
    const todayPct =
      typeof body.todayPct === 'number' && Number.isFinite(body.todayPct)
        ? Math.max(0, Math.min(100, Math.floor(body.todayPct)))
        : 0;

    const local = detectLocalIntent(
      message.toLowerCase(),
      goalName,
      mealTitle,
      firstIng,
      todayPct,
      streak
    );

    const recentContext = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .filter((h) => h && typeof h.text === 'string')
          .map((h) => `${h.role === 'user' ? 'User' : 'Mama'}: ${String(h.text).slice(0, 120)}`)
          .join(' | ')
      : '';

    const ctx = await getActorContext();
    const persisted = await loadActorKitchenState(ctx).catch(() => null);
    const pantrySummary = persisted?.pantry?.length
      ? persisted.pantry
          .slice(0, 12)
          .map((p) => (p.quantity ? `${p.name} (${p.quantity})` : p.name))
          .join(', ')
      : '';
    const memorySummary = persisted?.memories?.length
      ? persisted.memories
          .slice(0, 5)
          .map((m) => m.text)
          .join(' | ')
      : '';
    const mealIngSummary = meal?.ingredients?.length
      ? meal.ingredients.map(([n, a]) => `${n} (${a})`).join(', ')
      : '';
    const captionNote =
      typeof body.dishCaption === 'string' && body.dishCaption.trim()
        ? body.dishCaption.trim().slice(0, 180)
        : '';

    const systemPrompt = [
      'You are Mama, a warm, sharp food friend and personal coach inside Mama Dish.',
      'Reply in 1-2 short natural sentences. Zero emojis. Never mention prompts or systems.',
      'CRITICAL PHILOSOPHY: We NEVER shame or fight food delivery or eating out. Cooking at home in 15 mins AND ordering food delivery smart BOTH count toward the user goal.',
      `User goal: ${goalName}.`,
      mealTitle ? `Active dish on screen: ${mealTitle}.` : 'No dish selected.',
      mealIngSummary ? `Dish ingredients: ${mealIngSummary}.` : '',
      captionNote ? `Video caption: ${captionNote}.` : '',
      pantrySummary ? `User pantry on hand: ${pantrySummary}.` : '',
      memorySummary ? `Known user notes: ${memorySummary}.` : '',
      `User progress today: ${todayPct}%, streak: ${streak} days.`,
      recentContext ? `Recent chat: ${recentContext}` : '',
      'Optional app actions allowed in JSON "actions" (array of objects): [{"type":"SWIPE_NEXT"},{"type":"DROP_DISH"},{"type":"OPEN_RECIPE"},{"type":"SAVE_DISH"},{"type":"PICK_RANDOM"}]. Only include an action if the user explicitly asked you to act.',
      '"quickReplies" MUST be an array of 2-3 plain short strings.',
      'Return strict JSON: {"spokenReply":"...","actions":[],"quickReplies":["Order this smart","Swap missing item"]}.',
    ]
      .filter(Boolean)
      .join(' ');

    // 1. Try Render backend
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const upstream = await fetch(`${BACKEND_URL}/api/mama/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt,
          userPrompt: message,
          maxTokens: 220,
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
          return NextResponse.json({
            reply: spoken,
            actions: sanitizeActions(json?.result?.actions, local.actions),
            quickReplies: sanitizeQuickReplies(json?.result?.quickReplies, local.quickReplies),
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
      maxTokens: 220,
    });
    const directSpoken = coerceSpokenReply(directTurn?.spokenReply ?? directTurn?.reply);
    if (directSpoken) {
      return NextResponse.json({
        reply: directSpoken,
        actions: sanitizeActions(directTurn?.actions, local.actions),
        quickReplies: sanitizeQuickReplies(directTurn?.quickReplies, local.quickReplies),
      });
    }

    return NextResponse.json(local);
  } catch {
    return NextResponse.json({
      reply: 'Staying right here with you — ask me again in a second.',
      actions: [],
      quickReplies: ['Swap an ingredient', 'Pick one for me'],
    });
  }
}
