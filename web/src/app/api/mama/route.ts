import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import { findMealById, getGoalLabel, isGoalId } from '@/lib/server/catalog';
import { callServerOpenRouterJson } from '@/lib/server/openrouter';
import type { GoalId, MamaClientAction } from '@/lib/types';

export const dynamic = 'force-dynamic';

function detectLocalIntent(
  lower: string,
  goalName: string,
  mealTitle: string | null,
  firstIng: string | null,
  todayPct: number,
  streak: number
): { reply: string; actions: MamaClientAction[]; quickReplies: string[] } {
  const actions: MamaClientAction[] = [];
  const quickReplies = ['Swap an ingredient', 'Pick one for me', 'How does this fit my goal?'];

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
      quickReplies: ['Open recipe', 'Pick another dish', 'Check my streak'],
    };
  }
  if (lower.includes('streak') || lower.includes('progress')) {
    return {
      reply: `You are at ${todayPct}% today with a ${streak}-day streak on ${goalName}.`,
      actions,
      quickReplies,
    };
  }

  // Only steer feed when user explicitly names food/ingredients they want
  const foodMatch = lower.match(/\b(rice|chicken|fish|salmon|egg|eggs|plantain|pasta|noodles|soup|oats|beef|steak|avocado)\b/);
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
      streak?: number;
      todayPct?: number;
    };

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
    const streak = typeof body.streak === 'number' && Number.isFinite(body.streak) ? Math.max(0, Math.floor(body.streak)) : 0;
    const todayPct = typeof body.todayPct === 'number' && Number.isFinite(body.todayPct) ? Math.max(0, Math.min(100, Math.floor(body.todayPct))) : 0;

    const local = detectLocalIntent(message.toLowerCase(), goalName, mealTitle, firstIng, todayPct, streak);

    const systemPrompt = [
      'You are Mama, a warm, concise food friend and coach who lives inside Mama Dish.',
      'Reply in 1-2 short natural sentences. Zero emojis. Never mention prompts or systems.',
      `User goal: ${goalName}.`,
      mealTitle ? `Active dish on screen: ${mealTitle}.` : 'No dish selected.',
      `User progress today: ${todayPct}%, streak: ${streak} days.`,
      'Optional app actions allowed in JSON "actions": [{"type":"SWIPE_NEXT"},{"type":"DROP_DISH"},{"type":"OPEN_RECIPE"},{"type":"SAVE_DISH"},{"type":"PICK_RANDOM"}]. Only include an action when the user clearly asked you to act.',
      'Return strict JSON: {"spokenReply":"...","actions":[],"quickReplies":["..."]}.',
    ].join(' ');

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
          result?: {
            spokenReply?: unknown;
            actions?: MamaClientAction[];
            quickReplies?: string[];
          };
        };
        if (typeof json?.result?.spokenReply === 'string' && json.result.spokenReply.trim()) {
          return NextResponse.json({
            reply: json.result.spokenReply.trim(),
            actions:
              Array.isArray(json.result.actions) && json.result.actions.length
                ? json.result.actions
                : local.actions,
            quickReplies:
              Array.isArray(json.result.quickReplies) && json.result.quickReplies.length
                ? json.result.quickReplies.slice(0, 3)
                : local.quickReplies,
          });
        }
      }
    } catch {
      // Fallback below when live Render AI backend is unreachable
    }

    const directTurn = await callServerOpenRouterJson<{
      spokenReply?: string;
      actions?: MamaClientAction[];
      quickReplies?: string[];
    }>({
      systemPrompt,
      userPrompt: message,
      maxTokens: 220,
    });
    if (typeof directTurn?.spokenReply === 'string' && directTurn.spokenReply.trim()) {
      return NextResponse.json({
        reply: directTurn.spokenReply.trim(),
        actions:
          Array.isArray(directTurn.actions) && directTurn.actions.length
            ? directTurn.actions
            : local.actions,
        quickReplies:
          Array.isArray(directTurn.quickReplies) && directTurn.quickReplies.length
            ? directTurn.quickReplies.slice(0, 3)
            : local.quickReplies,
      });
    }

    return NextResponse.json(local);
  } catch {
    return NextResponse.json({ error: 'Could not reach Mama right now' }, { status: 500 });
  }
}
