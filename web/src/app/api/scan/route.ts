import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import { getGoalLabel, isGoalId } from '@/lib/server/catalog';
import { callServerOpenRouterJson } from '@/lib/server/openrouter';
import type { VisionScanResult, VisionScanTarget } from '@/lib/types';

export const dynamic = 'force-dynamic';

const KNOWN_FOOD_WORDS =
  /\b(rice|jollof|chicken|fish|salmon|mackerel|catfish|sardine|tuna|shrimp|egg|eggs|omelette|plantain|dodo|yam|potato|pasta|spaghetti|noodle|indomie|soup|stew|beans|lentil|chickpea|tofu|beef|steak|meat|goat|turkey|pork|bacon|bread|toast|sandwich|burger|pizza|fries|salad|greens|spinach|avocado|tomato|cucumber|oat|oats|yogurt|berry|fruit|banana|apple|peanut|milk|cheese|butter|curry|wrap|shawarma|akara|moi|garri|eba|fufu|amala|egusi|okra|suya|chapati|waakye|porridge|cereal|pancake|waffle|tea|coffee|smoothie)\b/i;

const NON_FOOD_WORDS =
  /\b(black|blank|nothing|empty|dark|wall|desk|floor|phone|hand|face|laptop|screen|test|asdf|qwerty|none)\b/i;

function scoreTypedFood(
  target: VisionScanTarget,
  goalLabel: string,
  hintText: string
): { ok: true; result: VisionScanResult } | { ok: false; reason: string } {
  const cleanHint = hintText.trim();
  if (cleanHint.length < 3 || (NON_FOOD_WORDS.test(cleanHint) && !KNOWN_FOOD_WORDS.test(cleanHint))) {
    return {
      ok: false,
      reason:
        "That doesn't look like a food item — type the actual dish or ingredients (e.g. \"Jollof rice and chicken\" or \"eggs, spinach, tomatoes\").",
    };
  }
  if (!KNOWN_FOOD_WORDS.test(cleanHint) && cleanHint.split(/\s+/).length < 2) {
    return {
      ok: false,
      reason:
        'Could not recognize that dish — enter a clearer food name (e.g. "grilled fish and rice" or "boiled eggs").',
    };
  }

  if (target === 'ingredients') {
    const parsed = cleanHint
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    return {
      ok: true,
      result: {
        isFood: true,
        scanTarget: 'ingredients',
        dishName: 'Kitchen Ingredients',
        detectedItems: parsed,
        goalFitScore: 86,
        goalDelta: 34,
        proteinEstimate: '~30g potential',
        impactTag: `Ready for ${goalLabel}`,
        quickFixTip: 'Keep cooking oil light and pair protein with greens.',
        mamaVerdict: `Using ${parsed.join(', ')} — matching your feed to what you have.`,
      },
    };
  }

  const lower = cleanHint.toLowerCase();
  const isHeavy = /fries|soda|cake|donut|burger|pizza|deep.?fried|ice cream|pastry|shawarma/.test(lower);
  const isHighProtein = /chicken|fish|salmon|mackerel|catfish|egg|steak|beef|turkey|tuna|yogurt|beans|lentil|tofu/.test(lower);
  const score = isHeavy ? 44 : isHighProtein ? 88 : 74;
  const delta = isHeavy ? 12 : isHighProtein ? 34 : 24;

  return {
    ok: true,
    result: {
      isFood: true,
      scanTarget: 'plate',
      dishName: cleanHint,
      detectedItems: cleanHint.split(/[,+&]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5),
      goalFitScore: score,
      goalDelta: delta,
      proteinEstimate: isHighProtein ? '~32g protein' : isHeavy ? '~15g protein' : '~18g protein',
      impactTag: isHeavy ? `Heavy Oil · ${goalLabel}` : `Fits ${goalLabel}`,
      quickFixTip: isHeavy
        ? 'Drink water and make your next meal lean protein + greens.'
        : isHighProtein
        ? 'Great protein anchor — keep added oil light.'
        : 'Add boiled eggs, fish, or chicken on the side to boost protein.',
      mamaVerdict: isHeavy
        ? `${cleanHint} is higher in grease/sugar for ${goalLabel}, so balance it out on your next plate.`
        : `${cleanHint} works well toward ${goalLabel} today.`,
    },
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      imageBase64?: string;
      textHint?: string;
      goal?: string;
      scanTarget?: string;
    };

    const goal = isGoalId(body.goal) ? body.goal : 'balanced';
    const goalLabel = getGoalLabel(goal);
    const target: VisionScanTarget =
      body.scanTarget === 'ingredients' ? 'ingredients' : 'plate';
    const hint = typeof body.textHint === 'string' ? body.textHint.trim().slice(0, 220) : '';
    const rawImg = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';

    if (!rawImg && !hint) {
      return NextResponse.json(
        { error: 'Snap a clear photo of your food or type what is on your plate.' },
        { status: 400 }
      );
    }

    if (rawImg && rawImg.length > 3_800_000) {
      return NextResponse.json({ error: 'Image is too large.' }, { status: 413 });
    }

    const systemPrompt = [
      'You are Mama, an honest food & nutrition vision coach.',
      `User goal: ${goalLabel}. Scan mode: ${target}.`,
      'CRITICAL RULE: If the image is dark, blurry, blank, a person, a wall, a screen, or does NOT clearly show real food or kitchen ingredients, you MUST return {"isFood":false,"dishName":"No food detected","detectedItems":[],"goalFitScore":0,"goalDelta":0,"proteinEstimate":"0g","impactTag":"Not Food","quickFixTip":"Point the camera at a well-lit plate or ingredients.","mamaVerdict":"I cannot see any food in this photo — turn on a light and point straight at your meal."}.',
      'Only if real food/ingredients are clearly visible, return strict JSON:',
      '{"isFood":true,"dishName":"...","detectedItems":["..."],"goalFitScore":85,"goalDelta":34,"proteinEstimate":"~32g protein","impactTag":"Strong Fit","quickFixTip":"...","mamaVerdict":"1 short sentence, zero emojis"}',
    ].join(' ');

    if (rawImg) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        const upstream = await fetch(`${BACKEND_URL}/api/mama/scan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: rawImg,
            systemPrompt,
            userPrompt: hint
              ? `Analyze this ${target} photo (user note: ${hint}) for ${goalLabel}. Reject if no food is clearly visible.`
              : `Analyze this ${target} photo for ${goalLabel}. Reject with isFood:false if dark, blank, or not food.`,
          }),
          signal: controller.signal,
          cache: 'no-store',
        });
        clearTimeout(timer);

        if (upstream.ok) {
          const json = (await upstream.json()) as { result?: Partial<VisionScanResult> };
          const r = json?.result;
          if (r && r.isFood === false) {
            return NextResponse.json(
              {
                error:
                  r.mamaVerdict ||
                  'No clear food spotted in that photo — point your camera at a well-lit plate and try again.',
                notFood: true,
              },
              { status: 422 }
            );
          }
          if (r && typeof r.dishName === 'string' && r.dishName.trim()) {
            const result: VisionScanResult = {
              isFood: true,
              scanTarget: target,
              dishName: r.dishName,
              detectedItems: Array.isArray(r.detectedItems)
                ? r.detectedItems.map(String).slice(0, 10)
                : [],
              goalFitScore: Math.max(0, Math.min(100, Number(r.goalFitScore) || 80)),
              goalDelta: Math.max(5, Math.min(50, Number(r.goalDelta) || 34)),
              proteinEstimate: typeof r.proteinEstimate === 'string' ? r.proteinEstimate : '~28g protein',
              impactTag: typeof r.impactTag === 'string' ? r.impactTag : `Fits ${goalLabel}`,
              quickFixTip: typeof r.quickFixTip === 'string' ? r.quickFixTip : 'Pair with water and greens.',
              mamaVerdict:
                typeof r.mamaVerdict === 'string'
                  ? r.mamaVerdict
                  : `${r.dishName} checked against ${goalLabel}.`,
            };
            return NextResponse.json({ success: true, result });
          }
        }
      } catch {
        // Vision AI upstream unreachable or out of credits — try server-only OPENROUTER_API_KEY in web/.env.local!
      }

      const directDataUrl = rawImg.startsWith('data:')
        ? rawImg
        : `data:image/jpeg;base64,${rawImg}`;
      const directVision = await callServerOpenRouterJson<Partial<VisionScanResult>>({
        systemPrompt,
        userPrompt: hint
          ? `Analyze this ${target} photo (user note: ${hint}) for ${goalLabel}. Reject if no food is clearly visible.`
          : `Analyze this ${target} photo for ${goalLabel}. Reject with isFood:false if dark, blank, or not food.`,
        imageDataUrl: directDataUrl,
        maxTokens: 360,
      });

      if (directVision) {
        if (directVision.isFood === false) {
          return NextResponse.json(
            {
              error:
                directVision.mamaVerdict ||
                'No clear food spotted in that photo — point your camera at a well-lit plate and try again.',
              notFood: true,
            },
            { status: 422 }
          );
        }
        if (typeof directVision.dishName === 'string' && directVision.dishName.trim()) {
          return NextResponse.json({
            success: true,
            result: {
              isFood: true,
              scanTarget: target,
              dishName: directVision.dishName,
              detectedItems: Array.isArray(directVision.detectedItems)
                ? directVision.detectedItems.map(String).slice(0, 10)
                : [],
              goalFitScore: Math.max(0, Math.min(100, Number(directVision.goalFitScore) || 80)),
              goalDelta: Math.max(5, Math.min(50, Number(directVision.goalDelta) || 34)),
              proteinEstimate:
                typeof directVision.proteinEstimate === 'string'
                  ? directVision.proteinEstimate
                  : '~28g protein',
              impactTag:
                typeof directVision.impactTag === 'string'
                  ? directVision.impactTag
                  : `Fits ${goalLabel}`,
              quickFixTip:
                typeof directVision.quickFixTip === 'string'
                  ? directVision.quickFixTip
                  : 'Pair with water and greens.',
              mamaVerdict:
                typeof directVision.mamaVerdict === 'string'
                  ? directVision.mamaVerdict
                  : `${directVision.dishName} checked against ${goalLabel}.`,
            } satisfies VisionScanResult,
          });
        }
      }

      // If user ALSO typed what the dish is alongside the photo, score their typed dish honestly
      if (hint) {
        const typed = scoreTypedFood(target, goalLabel, hint);
        if (!typed.ok) {
          return NextResponse.json({ error: typed.reason }, { status: 422 });
        }
        return NextResponse.json({ success: true, result: typed.result });
      }

      // NEVER fake a positive score on an unverified photo! Tell the user honestly.
      return NextResponse.json(
        {
          error:
            'Live camera vision AI is temporarily offline on the server (OpenRouter/Groq key needs credits) — type your dish name below to score it right now.',
          visionOffline: true,
        },
        { status: 503 }
      );
    }

    // Text-only scan: try live AI first, then strict food-word validator (never accepts "black" / gibberish)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const upstream = await fetch(`${BACKEND_URL}/api/mama/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt,
          userPrompt: `User typed this ${target}: "${hint}". If this is not real food, set isFood:false.`,
          maxTokens: 260,
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (upstream.ok) {
        const json = (await upstream.json()) as { result?: Partial<VisionScanResult> };
        const r = json?.result;
        if (r && r.isFood === false) {
          return NextResponse.json(
            { error: r.mamaVerdict || 'That does not look like food — enter a real dish or ingredient.' },
            { status: 422 }
          );
        }
        if (r && typeof r.dishName === 'string' && r.dishName.trim()) {
          const fallback = scoreTypedFood(target, goalLabel, hint);
          const base = fallback.ok
            ? fallback.result
            : {
                isFood: true,
                scanTarget: target,
                dishName: r.dishName,
                detectedItems: [hint],
                goalFitScore: 78,
                goalDelta: 28,
                proteinEstimate: '~24g protein',
                impactTag: `Fits ${goalLabel}`,
                quickFixTip: 'Pair with water and greens.',
                mamaVerdict: `${r.dishName} checked for ${goalLabel}.`,
              };
          return NextResponse.json({
            success: true,
            result: { ...base, ...r, isFood: true, scanTarget: target },
          });
        }
      }
    } catch {
      // Fall through to strict typed food scorer
    }

    const typed = scoreTypedFood(target, goalLabel, hint);
    if (!typed.ok) {
      return NextResponse.json({ error: typed.reason }, { status: 422 });
    }
    return NextResponse.json({ success: true, result: typed.result });
  } catch {
    return NextResponse.json({ error: 'Scan failed. Please try again.' }, { status: 500 });
  }
}
