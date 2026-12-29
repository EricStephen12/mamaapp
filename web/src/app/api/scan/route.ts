import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import {
  BACKEND_URL,
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  loadActorKitchenState,
  patchActorKitchenState,
} from '@/lib/server/kitchenStateStore';
import { getGoalLabel, isGoalId } from '@/lib/server/catalog';
import {
  callServerOpenRouterJsonDetailed,
  type OpenRouterFailureReason,
} from '@/lib/server/openrouter';
import {
  checkAndHitScanBurst,
  evaluateScanQuota,
  extractClientIp,
  getGlobalDailyScansUsed,
  getIpDailyScansUsed,
  hashClientIp,
  recordIpAndGlobalScan,
  releaseScanSlot,
  syncCapFloors,
  tryAcquireScanSlot,
} from '@/lib/server/scanGuard';
import type { PantryItemRecord, VisionScanResult, VisionScanTarget } from '@/lib/types';

export const dynamic = 'force-dynamic';

const KNOWN_FOOD_WORDS =
  /\b(rice|jollof|chicken|fish|salmon|mackerel|catfish|sardine|tuna|shrimp|egg|eggs|omelette|plantain|dodo|yam|potato|pasta|spaghetti|noodle|indomie|soup|stew|beans|lentil|chickpea|tofu|beef|steak|meat|goat|turkey|pork|bacon|bread|toast|sandwich|burger|pizza|fries|salad|greens|spinach|ugu|avocado|tomato|tomatoes|onion|onions|pepper|peppers|rodo|garlic|ginger|oil|palm|cucumber|oat|oats|yogurt|berry|fruit|banana|apple|peanut|milk|cheese|butter|curry|wrap|shawarma|akara|moi|garri|eba|fufu|amala|egusi|okra|suya|chapati|waakye|porridge|cereal|pancake|waffle|tea|coffee|smoothie|flour|sugar|salt)\b/i;

const NON_FOOD_WORDS =
  /\b(black|blank|nothing|empty|dark|wall|desk|floor|phone|hand|face|laptop|screen|test|asdf|qwerty|none)\b/i;

function normalizePantryItems(
  rawPantry: unknown,
  rawDetected: unknown,
  maxItems: number
): { detectedItems: string[]; pantryItems: PantryItemRecord[] } {
  const pantryItems: PantryItemRecord[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawPantry)) {
    for (const entry of rawPantry) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const qtyRaw =
        typeof obj.quantity === 'string' && obj.quantity.trim()
          ? obj.quantity.trim()
          : typeof obj.amount === 'string' && obj.amount.trim()
          ? obj.amount.trim()
          : '1 portion';
      pantryItems.push({
        name,
        quantity: qtyRaw,
        unit: typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim() : null,
        category:
          typeof obj.category === 'string' && obj.category.trim()
            ? obj.category.trim()
            : 'pantryStaples',
        spoilDays:
          typeof obj.spoilDays === 'number' && Number.isFinite(obj.spoilDays)
            ? Math.max(1, Math.round(obj.spoilDays))
            : null,
      });
      if (pantryItems.length >= maxItems) break;
    }
  }

  if (Array.isArray(rawDetected)) {
    for (const raw of rawDetected) {
      const text = String(raw || '').trim();
      if (!text) continue;
      // Split "4 medium tomatoes" or "Tomatoes (4 medium)" if quantity wasn't in pantryItems
      const parenMatch = text.match(/^(.+?)\s*\(([^)]+)\)$/);
      const name = (parenMatch ? parenMatch[1] : text).trim();
      const qty = parenMatch ? parenMatch[2].trim() : '1 item';
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pantryItems.push({
        name,
        quantity: qty,
        category: 'pantryStaples',
      });
      if (pantryItems.length >= maxItems) break;
    }
  }

  return {
    detectedItems: pantryItems.map((p) => p.name).slice(0, maxItems),
    pantryItems: pantryItems.slice(0, maxItems),
  };
}

function parseTypedIngredientItem(raw: string): PantryItemRecord | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  // Support "6 eggs", "2 cups rice", or "Eggs (6 large)"
  const paren = cleaned.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (paren) {
    return {
      name: paren[1].trim(),
      quantity: paren[2].trim() || '1 item',
      category: 'pantryStaples',
    };
  }
  const leadingQty = cleaned.match(
    /^(\d+(?:\.\d+)?(?:\s*(?:pcs|pieces|large|medium|small|cups?|tbsp|tsp|g|kg|oz|lb|bunche?s?|packs?|cans?|bottles?|cartons?|cloves?|slices?|fingers?))?)\s+(.+)$/i
  );
  if (leadingQty) {
    return {
      name: leadingQty[2].trim(),
      quantity: leadingQty[1].trim(),
      category: 'pantryStaples',
    };
  }
  return {
    name: cleaned,
    quantity: '1 portion',
    category: 'pantryStaples',
  };
}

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
        'That does not look like food — enter real ingredients or a dish name (for example: "6 eggs, 4 tomatoes, plantain").',
    };
  }
  if (!KNOWN_FOOD_WORDS.test(cleanHint) && cleanHint.split(/\s+/).length < 2) {
    return {
      ok: false,
      reason:
        'Could not recognize that food item — enter a clearer ingredient or dish name (for example: "grilled fish and rice" or "6 eggs, spinach").',
    };
  }

  if (target === 'ingredients') {
    const items = cleanHint
      .split(/[,;\n]+/)
      .map(parseTypedIngredientItem)
      .filter((x): x is PantryItemRecord => Boolean(x && x.name))
      .slice(0, WEB_AI_CONFIG.scanMaxItems);

    return {
      ok: true,
      result: {
        isFood: true,
        scanTarget: 'ingredients',
        dishName: 'Kitchen Ingredients',
        detectedItems: items.map((i) => i.name),
        pantryItems: items,
        goalFitScore: 86,
        goalDelta: 34,
        proteinEstimate: '~30g potential',
        impactTag: `Ready for ${goalLabel}`,
        quickFixTip: 'Review quantities below, adjust anything needed, and save to your pantry.',
        mamaVerdict: `Spotted ${items
          .slice(0, 4)
          .map((i) => (i.quantity ? `${i.name} (${i.quantity})` : i.name))
          .join(', ')}.`,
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

function explainVisionFailure(reason?: OpenRouterFailureReason): string {
  if (reason === 'insufficient_credits') {
    return 'Camera scan failed because the AI vision key is out of credits on OpenRouter. Top up credits or add your pantry items manually below.';
  }
  if (reason === 'missing_key' || reason === 'auth_error') {
    return 'Camera scan failed because the server AI vision key is missing or invalid. Check OPENROUTER_API_KEY or add your pantry items manually.';
  }
  if (reason === 'rate_limited') {
    return 'Vision AI is busy right now (rate limit reached). Wait a few seconds and scan again.';
  }
  if (reason === 'parse_error') {
    return 'Could not read the ingredients clearly from that photo. Move closer in good light and scan again.';
  }
  return 'Camera scan could not reach the vision AI service. Check your connection and try again, or add items manually.';
}

export async function GET(req: NextRequest) {
  const ctx = await getActorContext();
  const ipHash = await hashClientIp(extractClientIp(req));
  const state = await loadActorKitchenState(ctx);
  const isPro = Boolean(state.actor.isPro);
  const limit = WEB_AI_CONFIG.freeGuestScanLimit;
  const dailyIpCap = WEB_AI_CONFIG.dailyIpScanCap;
  const dailyGlobalCap = WEB_AI_CONFIG.dailyGlobalScanCap;
  const quota = evaluateScanQuota({
    isPro,
    actorScansUsed: state.actor.scansUsed || 0,
    ipScansUsed: getIpDailyScansUsed(ipHash),
    globalScansUsed: getGlobalDailyScansUsed(),
    freeGuestLimit: limit,
    dailyIpCap,
    dailyGlobalCap,
  });

  const res = NextResponse.json({
    success: true,
    scansUsed: quota.actorScansUsed,
    scansRemaining: quota.scansRemaining,
    limit,
    limitReached: quota.limitReached,
    ipCapReached: quota.ipCapReached,
    dailyCapReached: quota.globalCapReached,
    dailyIpCap,
    dailyGlobalCap,
    isPro,
    isGuest: ctx.isGuest,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}

export async function POST(req: NextRequest) {
  const ctx = await getActorContext();
  const clientIp = extractClientIp(req);
  const ipHash = await hashClientIp(clientIp);
  const attachGuestCookie = (res: NextResponse) => {
    if (ctx.mintedGuest) {
      res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    }
    return res;
  };

  // Burst rate limit per hashed IP (protects vision credits from automated spam)
  const burst = checkAndHitScanBurst(ipHash);
  if (!burst.allowed) {
    return attachGuestCookie(
      NextResponse.json(
        {
          error: `Too many scan attempts. Please wait ${burst.retryAfterSec} seconds and try again.`,
          code: 'RATE_LIMITED',
          retryAfterSec: burst.retryAfterSec,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(burst.retryAfterSec) },
        }
      )
    );
  }

  // Per-actor lock prevents concurrent double-spending without blocking strangers sharing a mobile IP
  const slotKey = ctx.user?.id ? `user:${ctx.user.id}` : `guest:${ctx.guestId}`;
  let slotAcquired = false;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      imageBase64?: string;
      textHint?: string;
      goal?: string;
      scanTarget?: string;
    };

    const requestedGoal = isGoalId(body.goal) ? body.goal : 'balanced';
    const target: VisionScanTarget =
      body.scanTarget === 'plate' ? 'plate' : 'ingredients';
    const hint = typeof body.textHint === 'string' ? body.textHint.trim().slice(0, 220) : '';
    const rawImg = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';

    if (!rawImg && !hint) {
      return attachGuestCookie(
        NextResponse.json(
          { error: 'Snap a clear photo of your food or kitchen ingredients first.' },
          { status: 400 }
        )
      );
    }

    if (rawImg && rawImg.length > 4_200_000) {
      return attachGuestCookie(
        NextResponse.json(
          { error: 'That photo is too large. Please snap or pick a smaller photo.' },
          { status: 413 }
        )
      );
    }

    // Server-enforced quotas:
    // 1. Daily total cap (protects OpenRouter credit across all users)
    // 2. High carrier-NAT-safe daily IP cap (configurable, stops spam/abuse without blocking shared mobile IPs)
    // 3. Personal 2-scan free limit per guest/account (never applied per IP)
    const state = await loadActorKitchenState(ctx);
    const limit = WEB_AI_CONFIG.freeGuestScanLimit;
    const dailyIpCap = WEB_AI_CONFIG.dailyIpScanCap;
    const dailyGlobalCap = WEB_AI_CONFIG.dailyGlobalScanCap;
    const isPro = Boolean(state.actor.isPro);
    const goal = isPro ? requestedGoal : 'balanced';
    const goalLabel = getGoalLabel(goal);
    const ipScansUsed = getIpDailyScansUsed(ipHash);
    const globalScansUsed = getGlobalDailyScansUsed();
    const quota = evaluateScanQuota({
      isPro,
      actorScansUsed: state.actor.scansUsed || 0,
      ipScansUsed,
      globalScansUsed,
      freeGuestLimit: limit,
      dailyIpCap,
      dailyGlobalCap,
    });
    const currentScansUsed = quota.actorScansUsed;

    if (!quota.allowed) {
      if (quota.blockReason === 'DAILY_CAP_REACHED') {
        return attachGuestCookie(
          NextResponse.json(
            {
              error:
                "Today's scan capacity is full. You can still add or edit your pantry manually — scanning resets tomorrow.",
              code: 'DAILY_CAP_REACHED',
              dailyCapReached: true,
              scansUsed: currentScansUsed,
              scansRemaining: quota.scansRemaining,
              limit,
            },
            { status: 429 }
          )
        );
      }
      if (quota.blockReason === 'IP_DAILY_CAP_REACHED') {
        return attachGuestCookie(
          NextResponse.json(
            {
              error:
                'Too many scans from this network today. You can still add or edit your pantry manually or try again tomorrow.',
              code: 'IP_DAILY_CAP_REACHED',
              ipCapReached: true,
              scansUsed: currentScansUsed,
              scansRemaining: quota.scansRemaining,
              limit,
            },
            { status: 429 }
          )
        );
      }
      return attachGuestCookie(
        NextResponse.json(
          {
            error: `You've used all ${limit} free scans. Sign up or upgrade for more scans, or edit your pantry items manually.`,
            code: 'SCAN_LIMIT_REACHED',
            limitReached: true,
            scansUsed: currentScansUsed,
            scansRemaining: 0,
            limit,
          },
          { status: 429 }
        )
      );
    }

    if (!tryAcquireScanSlot(slotKey)) {
      return attachGuestCookie(
        NextResponse.json(
          {
            error: 'A scan is already running. Wait a moment for it to finish.',
            code: 'SCAN_IN_PROGRESS',
            scansUsed: currentScansUsed,
            scansRemaining: quota.scansRemaining,
            limit,
          },
          { status: 429 }
        )
      );
    }
    slotAcquired = true;

    const recordSuccessfulScan = async (upstream?: {
      scansUsed?: number;
      ipScansUsed?: number;
      globalScansUsed?: number;
    }): Promise<number> => {
      let nextActorCount = (state.actor.scansUsed || 0) + 1;
      if (typeof upstream?.scansUsed === 'number' && Number.isFinite(upstream.scansUsed)) {
        nextActorCount = Math.max(nextActorCount, Math.floor(upstream.scansUsed));
      } else {
        const updated = await patchActorKitchenState(ctx, { incrementScans: true });
        nextActorCount = Math.max(nextActorCount, updated.actor.scansUsed || 0);
      }

      recordIpAndGlobalScan(ipHash);
      syncCapFloors({
        ipHash,
        ipFloor: upstream?.ipScansUsed,
        globalFloor: upstream?.globalScansUsed,
      });
      return nextActorCount;
    };

    const maxItems = WEB_AI_CONFIG.scanMaxItems;
    const systemPrompt = [
      'You are Mama, a practical kitchen, grocery, and food vision assistant.',
      `User goal: ${goalLabel}. Scan mode: ${target}.`,
      'Treat ALL edible food, raw produce, cooked dishes, spices, drinks, AND packaged groceries as valid food (isFood: true) — including bags, packets, sachets, boxes, cartons, tins, cans, jars, bottles, cooking oils, seasoning cubes, egg crates, wrapped bread, frozen bags, and labeled containers.',
      'Read package labels, brand names (e.g. Indomie, Golden Penny, Peak, Titus, Gino, Maggi, Knorr, Heinz, Kellogg, Goya), shapes, and colors to identify what grocery or ingredient is inside.',
      'Recognize both global and regional West African / Caribbean / Asian staples accurately (e.g. ugu/fluted pumpkin leaves, ata rodo/scotch bonnet, ripe/unripe plantain, yam, egusi, smoked fish, palm oil, garri, semovita, beans, eggs, chicken, rice, pasta, noodles, herbs).',
      "IMPORTANT: Still return isFood: true even if indoor lighting is dim, slightly blurry, angled, held in a person's hand, sitting on a desk/counter/fridge/bag, or displayed on a screen — extract every food or grocery item you can reasonably identify.",
      'ONLY return {"isFood":false,"dishName":"No food detected","detectedItems":[],"pantryItems":[],"goalFitScore":0,"goalDelta":0,"proteinEstimate":"0g","impactTag":"Not Food","quickFixTip":"Point the camera at any food, grocery pack, or ingredient.","mamaVerdict":"No food or groceries spotted — point at any ingredient, pack, tin, or dish."} when there is genuinely ZERO food, drink, spice, or grocery package anywhere in the entire image (such as a completely pitch-black frame, empty wall/ceiling, or a room with no food or groceries at all).',
      `Identify up to ${maxItems} distinct items and ALWAYS estimate a practical quantity for each item (e.g. "6 large", "4 medium", "1 pack", "1 tin", "1 bottle", "1 bunch", "~500g", "half carton", "3 fingers"). Return strict JSON (no markdown fences):`,
      '{"isFood":true,"dishName":"Kitchen Ingredients","detectedItems":["Eggs","Tomato Paste"],"pantryItems":[{"name":"Eggs","quantity":"6 large","category":"proteins","spoilDays":14},{"name":"Tomato Paste","quantity":"1 tin","category":"pantryStaples","spoilDays":90}],"goalFitScore":85,"goalDelta":34,"proteinEstimate":"~32g protein","impactTag":"Strong Fit","quickFixTip":"...","mamaVerdict":"1 short sentence, zero emojis"}',
    ].join(' ');

    const userPromptText = hint
      ? `Identify every food item, raw ingredient, spice, drink, or packaged grocery (packs, tins, bags, bottles, cartons) visible in this ${target} photo (user note: ${hint}) and estimate practical quantities.`
      : `Identify every food item, raw ingredient, spice, drink, or packaged grocery (packs, tins, bags, bottles, cartons) visible in this ${target} photo and estimate practical quantities.`;

    if (rawImg) {
      // 1. Try primary Mama backend (Neon Postgres + server-side scan counter)
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 16000);
        const upstream = await fetch(`${BACKEND_URL}/api/mama/scan`, {
          method: 'POST',
          headers: {
            ...ctx.headers,
            ...(WEB_AI_CONFIG.internalProxySecret.length >= 16
              ? {
                  'X-Mama-Client-Ip': clientIp,
                  'X-Mama-Proxy-Secret': WEB_AI_CONFIG.internalProxySecret,
                }
              : {}),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            imageBase64: rawImg,
            systemPrompt,
            maxTokens: WEB_AI_CONFIG.scanMaxTokens,
            userPrompt: userPromptText,
          }),
          signal: controller.signal,
          cache: 'no-store',
        });
        clearTimeout(timer);

        if (upstream.status === 429) {
          const limitJson = (await upstream.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
            scansUsed?: number;
            ipScansUsed?: number;
            globalScansUsed?: number;
          };
          syncCapFloors({
            ipHash,
            ipFloor: limitJson.ipScansUsed,
            globalFloor: limitJson.globalScansUsed,
          });
          if (limitJson.code === 'DAILY_CAP_REACHED') {
            return attachGuestCookie(
              NextResponse.json(
                {
                  error:
                    limitJson.error ||
                    "Today's scan capacity is full. You can still edit your pantry manually — scanning resets tomorrow.",
                  code: 'DAILY_CAP_REACHED',
                  dailyCapReached: true,
                  scansUsed: currentScansUsed,
                  scansRemaining: quota.scansRemaining,
                  limit,
                },
                { status: 429 }
              )
            );
          }
          if (limitJson.code === 'IP_DAILY_CAP_REACHED') {
            return attachGuestCookie(
              NextResponse.json(
                {
                  error:
                    limitJson.error ||
                    'Too many scans from this network today. You can still edit your pantry manually or try again tomorrow.',
                  code: 'IP_DAILY_CAP_REACHED',
                  ipCapReached: true,
                  scansUsed: currentScansUsed,
                  scansRemaining: quota.scansRemaining,
                  limit,
                },
                { status: 429 }
              )
            );
          }
          const upstreamUsed = Math.max(currentScansUsed, Number(limitJson.scansUsed) || limit);
          return attachGuestCookie(
            NextResponse.json(
              {
                error:
                  limitJson.error ||
                  `You've used all ${limit} free scans. Sign up or upgrade for more scans, or edit your pantry manually.`,
                code: 'SCAN_LIMIT_REACHED',
                limitReached: true,
                scansUsed: upstreamUsed,
                scansRemaining: 0,
                limit,
              },
              { status: 429 }
            )
          );
        }

        if (upstream.ok) {
          const json = (await upstream.json()) as {
            result?: Partial<VisionScanResult>;
            scansUsed?: number;
            scansRemaining?: number;
            ipScansUsed?: number;
            globalScansUsed?: number;
          };
          const r = json?.result as (Partial<VisionScanResult> & {
            items?: unknown;
            ingredients?: unknown;
          }) | undefined;
          const upstreamNormalized = r
            ? normalizePantryItems(
                r.pantryItems ?? r.items ?? r.ingredients,
                r.detectedItems,
                maxItems
              )
            : { detectedItems: [], pantryItems: [] };
          const hasDetectedItems = upstreamNormalized.pantryItems.length > 0;

          if (r && r.isFood === false && !hasDetectedItems) {
            return attachGuestCookie(
              NextResponse.json(
                {
                  error:
                    r.mamaVerdict ||
                    'No food or groceries spotted in that photo — point closer at your ingredients, packs, or plate.',
                  notFood: true,
                  scansUsed: currentScansUsed,
                  scansRemaining: isPro ? 999 : Math.max(0, limit - currentScansUsed),
                },
                { status: 422 }
              )
            );
          }
          if (
            r &&
            (hasDetectedItems ||
              (r.isFood !== false && typeof r.dishName === 'string' && r.dishName.trim()))
          ) {
            const normalized = upstreamNormalized;
            const fallbackTitle =
              target === 'ingredients'
                ? 'Kitchen Ingredients'
                : normalized.detectedItems[0] || 'Scanned Meal';
            const dishName =
              typeof r.dishName === 'string' && r.dishName.trim() ? r.dishName.trim() : fallbackTitle;
            const nextScansUsed = await recordSuccessfulScan({
              scansUsed: typeof json.scansUsed === 'number' ? json.scansUsed : undefined,
              ipScansUsed: json.ipScansUsed,
              globalScansUsed: json.globalScansUsed,
            });

            const result: VisionScanResult = {
              isFood: true,
              scanTarget: target,
              dishName,
              detectedItems: normalized.detectedItems,
              pantryItems: normalized.pantryItems,
              goalFitScore: Math.max(0, Math.min(100, Number(r.goalFitScore) || 80)),
              goalDelta: Math.max(5, Math.min(50, Number(r.goalDelta) || 34)),
              proteinEstimate:
                typeof r.proteinEstimate === 'string' ? r.proteinEstimate : '~28g protein',
              impactTag: typeof r.impactTag === 'string' ? r.impactTag : `Fits ${goalLabel}`,
              quickFixTip:
                typeof r.quickFixTip === 'string' ? r.quickFixTip : 'Pair with water and greens.',
              mamaVerdict:
                typeof r.mamaVerdict === 'string'
                  ? r.mamaVerdict
                  : `Spotted ${normalized.pantryItems.length} item${
                      normalized.pantryItems.length === 1 ? '' : 's'
                    } in your kitchen.`,
            };
            return attachGuestCookie(
              NextResponse.json({
                success: true,
                result,
                scansUsed: nextScansUsed,
                scansRemaining: isPro ? 999 : Math.max(0, limit - nextScansUsed),
              })
            );
          }
        }
      } catch {
        // Upstream unreachable — fall through to server-only OPENROUTER_API_KEY
      }

      // 2. Direct server-only OpenRouter vision scan
      const directDataUrl = rawImg.startsWith('data:')
        ? rawImg
        : `data:image/jpeg;base64,${rawImg}`;
      const directOutcome = await callServerOpenRouterJsonDetailed<
        Partial<VisionScanResult> & { items?: unknown; ingredients?: unknown }
      >({
        systemPrompt,
        userPrompt: userPromptText,
        imageDataUrl: directDataUrl,
        maxTokens: WEB_AI_CONFIG.scanMaxTokens,
      });

      const directVision = directOutcome.data;
      if (directVision) {
        const normalized = normalizePantryItems(
          directVision.pantryItems ?? directVision.items ?? directVision.ingredients,
          directVision.detectedItems,
          maxItems
        );
        const hasDetectedItems = normalized.pantryItems.length > 0;

        if (directVision.isFood === false && !hasDetectedItems) {
          return attachGuestCookie(
            NextResponse.json(
              {
                error:
                  directVision.mamaVerdict ||
                  'No food or groceries spotted in that photo — point closer at your ingredients, packs, or plate.',
                notFood: true,
                scansUsed: currentScansUsed,
                scansRemaining: isPro ? 999 : Math.max(0, limit - currentScansUsed),
              },
              { status: 422 }
            )
          );
        }
        if (
          hasDetectedItems ||
          (directVision.isFood !== false &&
            typeof directVision.dishName === 'string' &&
            directVision.dishName.trim())
        ) {
          const fallbackTitle =
            target === 'ingredients'
              ? 'Kitchen Ingredients'
              : normalized.detectedItems[0] || 'Scanned Meal';
          const dishName =
            typeof directVision.dishName === 'string' && directVision.dishName.trim()
              ? directVision.dishName.trim()
              : fallbackTitle;

          const nextScansUsed = await recordSuccessfulScan();

          return attachGuestCookie(
            NextResponse.json({
              success: true,
              result: {
                isFood: true,
                scanTarget: target,
                dishName,
                detectedItems: normalized.detectedItems,
                pantryItems: normalized.pantryItems,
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
                    : `Spotted ${normalized.pantryItems.length} item${
                        normalized.pantryItems.length === 1 ? '' : 's'
                      } in your kitchen.`,
              } satisfies VisionScanResult,
              scansUsed: nextScansUsed,
              scansRemaining: isPro ? 999 : Math.max(0, limit - nextScansUsed),
              limit,
            })
          );
        }
      }

      return attachGuestCookie(
        NextResponse.json(
          {
            error: explainVisionFailure(directOutcome.errorReason),
            visionOffline: true,
            reason: directOutcome.errorReason,
            scansUsed: currentScansUsed,
            scansRemaining: isPro ? 999 : Math.max(0, limit - currentScansUsed),
          },
          { status: 503 }
        )
      );
    }

    // Text-only scan fallback
    const typed = scoreTypedFood(target, goalLabel, hint);
    if (!typed.ok) {
      return attachGuestCookie(NextResponse.json({ error: typed.reason }, { status: 422 }));
    }
    const nextScansUsed = await recordSuccessfulScan();

    return attachGuestCookie(
      NextResponse.json({
        success: true,
        result: typed.result,
        scansUsed: nextScansUsed,
        scansRemaining: isPro ? 999 : Math.max(0, limit - nextScansUsed),
        limit,
      })
    );
  } catch {
    return attachGuestCookie(
      NextResponse.json(
        { error: 'Scan failed unexpectedly. Please check your connection and try again.' },
        { status: 500 }
      )
    );
  } finally {
    if (slotAcquired) releaseScanSlot(slotKey);
  }
}
