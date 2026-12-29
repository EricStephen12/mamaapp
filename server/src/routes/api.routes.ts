import { Router, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { ensureKitchenPersistenceSchema } from '../db/kitchenSchema.js';
import { AuthRequest } from '../middleware/auth.middleware.js';

// Note: /api/health, /api/daily-edit, /api/kitchen/analyze, /api/recipes/generate,
// and /api/images/generate are public routes defined in server/src/index.ts
// (no auth required for AI generation endpoints).

export const apiRouter = Router();

/**
 * Helper to identify the authenticated user OR persistent guest user resolved by `requireAuthOrGuest`.
 * Never falls back to arbitrary rows in DB so user/guest isolation is strictly enforced.
 */
async function getTargetUser(req: Request) {
  await ensureKitchenPersistenceSchema();
  const userId = (req as AuthRequest).userId;
  if (!userId) {
    throw new Error('UNAUTHORIZED_ACTOR');
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { tasteProfile: true },
  });
  if (!user) {
    throw new Error('UNAUTHORIZED_ACTOR');
  }
  return user;
}

/**
 * User Profile & Preferences
 * GET /api/user/profile or GET /api/user/preferences
 */
apiRouter.get(['/user/profile', '/user/preferences'], async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    res.json(user);
  } catch (error) {
    console.error('[API] /user/preferences error:', error);
    res.status(500).json({ error: 'Failed to fetch user preferences' });
  }
});

/**
 * Update User Kitchen Pass & Taste Profile in Neon DB
 * POST /api/user/preferences
 */
apiRouter.post('/user/preferences', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const {
      country,
      countryName,
      currencyCode,
      currencySymbol,
      weeklyBudget,
      spentThisWeek,
      cuisineAnchor,
      cuisineLabel,
      cookingGear,
      cookingGearLabel,
      timeLimitMinutes,
      timeLimitLabel,
      stapleBase,
      stapleBaseLabel,
      spiceLevel,
      dietaryRestrictions,
      bodyGoal,
    } = req.body;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(country ? { country } : {}),
        ...(countryName ? { countryName } : {}),
        ...(currencyCode ? { currencyCode } : {}),
        ...(currencySymbol ? { currencySymbol } : {}),
        ...(weeklyBudget !== undefined ? { weeklyBudget: Number(weeklyBudget) } : {}),
        ...(spentThisWeek !== undefined ? { spentThisWeek: Number(spentThisWeek) } : {}),
        ...(typeof bodyGoal === 'string' && bodyGoal.trim()
          ? { bodyGoal: user.isPro ? bodyGoal.trim() : 'balanced' }
          : {}),
      },
    });

    if (cuisineAnchor || cookingGear || timeLimitMinutes || stapleBase || spiceLevel) {
      await prisma.tasteProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          cuisineAnchor: cuisineAnchor || 'african_caribbean',
          cuisineLabel: cuisineLabel || 'African & Caribbean',
          cookingGear: cookingGear || 'one_pan',
          cookingGearLabel: cookingGearLabel || '1 Pan & Burner',
          timeLimitMinutes: Number(timeLimitMinutes) || 12,
          timeLimitLabel: timeLimitLabel || 'Under 15 mins',
          stapleBase: stapleBase || 'rice',
          stapleBaseLabel: stapleBaseLabel || 'Rice & Grains',
          spiceLevel: spiceLevel || 'warm',
          dietaryRestrictions: Array.isArray(dietaryRestrictions) ? dietaryRestrictions : [],
        },
        update: {
          ...(cuisineAnchor ? { cuisineAnchor } : {}),
          ...(cuisineLabel ? { cuisineLabel } : {}),
          ...(cookingGear ? { cookingGear } : {}),
          ...(cookingGearLabel ? { cookingGearLabel } : {}),
          ...(timeLimitMinutes ? { timeLimitMinutes: Number(timeLimitMinutes) } : {}),
          ...(timeLimitLabel ? { timeLimitLabel } : {}),
          ...(stapleBase ? { stapleBase } : {}),
          ...(stapleBaseLabel ? { stapleBaseLabel } : {}),
          ...(spiceLevel ? { spiceLevel } : {}),
          ...(dietaryRestrictions ? { dietaryRestrictions: Array.isArray(dietaryRestrictions) ? dietaryRestrictions : [] } : {}),
        },
      });
    }

    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { tasteProfile: true },
    });

    res.json({ success: true, user: fullUser });
  } catch (error) {
    console.error('[API] POST /user/preferences error:', error);
    res.status(500).json({ error: 'Failed to save preferences to database' });
  }
});

/**
 * Saved Meals Collection
 * GET /api/saved-meals
 */
apiRouter.get('/saved-meals', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const meals = await prisma.savedMeal.findMany({
      where: { userId: user.id },
      orderBy: { savedAt: 'desc' },
    });
    res.json(meals);
  } catch (error) {
    console.error('[API] /saved-meals error:', error);
    res.status(500).json({ error: 'Failed to fetch saved meals' });
  }
});

/**
 * Save Meal to Collection in Neon DB
 * POST /api/saved-meals
 */
apiRouter.post('/saved-meals', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const {
      mealId,
      title,
      type = 'home',
      cookTime = '15 min',
      cost = '$2.50',
      costNumeric = 2.5,
      imageUrl = '',
      recipeSteps = [],
      ingredients,
      spotName,
      vibe,
    } = req.body;

    if (!title) {
      res.status(400).json({ error: 'Meal title is required.' });
      return;
    }

    const resolvedMealId = mealId || `meal-${Date.now()}`;
    await prisma.savedMeal.deleteMany({
      where: {
        userId: user.id,
        mealId: resolvedMealId,
      },
    });

    let savedMeal;
    try {
      savedMeal = await prisma.savedMeal.create({
        data: {
          userId: user.id,
          mealId: resolvedMealId,
          title,
          type,
          cookTime,
          cost,
          costNumeric: Number(costNumeric) || 2.5,
          imageUrl: imageUrl || '',
          recipeSteps: Array.isArray(recipeSteps) ? recipeSteps : [],
          ingredients: ingredients ? (typeof ingredients === 'string' ? JSON.parse(ingredients) : ingredients) : undefined,
          spotName: spotName || null,
          vibe: vibe || null,
        },
      });
    } catch {
      // Auto-heal Neon DB SavedMeal columns if schema migration hasn't been pushed yet
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "SavedMeal" ADD COLUMN IF NOT EXISTS "ingredients" JSONB, ADD COLUMN IF NOT EXISTS "spotName" TEXT, ADD COLUMN IF NOT EXISTS "vibe" TEXT; ALTER TABLE "SavedMeal" ALTER COLUMN "imageUrl" DROP NOT NULL;`
      ).catch(() => {});

      savedMeal = await prisma.savedMeal.create({
        data: {
          userId: user.id,
          mealId: resolvedMealId,
          title,
          type,
          cookTime,
          cost,
          costNumeric: Number(costNumeric) || 2.5,
          imageUrl: imageUrl || '',
          recipeSteps: Array.isArray(recipeSteps) ? recipeSteps : [],
          ingredients: ingredients ? (typeof ingredients === 'string' ? JSON.parse(ingredients) : ingredients) : undefined,
          spotName: spotName || null,
          vibe: vibe || null,
        },
      });
    }

    res.json({ success: true, meal: savedMeal });
  } catch (error: any) {
    console.error('[API] POST /saved-meals error:', error);
    res.status(500).json({ error: error?.message || 'Failed to save meal to database' });
  }
});

/**
 * Remove Saved Meal from Neon DB
 * DELETE /api/saved-meals/:id
 */
apiRouter.delete('/saved-meals/:id', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const id = req.params.id as string;

    await prisma.savedMeal.deleteMany({
      where: {
        userId: user.id,
        OR: [{ id }, { mealId: id }],
      },
    });

    res.json({ success: true, removedId: id });
  } catch (error) {
    console.error('[API] DELETE /saved-meals/:id error:', error);
    res.status(500).json({ error: 'Failed to delete saved meal' });
  }
});

/**
 * Log Meal Decision (Cooked / Passed)
 * POST /api/decisions
 */
apiRouter.post('/decisions', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const { dishId, dishTitle, action, mealCost, passReason } = req.body;

    const decision = await prisma.mealDecision.create({
      data: {
        userId: user.id,
        dishId: dishId || 'dish-unknown',
        dishTitle: dishTitle || 'Unknown Dish',
        action: action || 'cooked',
        mealCost: parseFloat(mealCost) || 0,
        passReason: passReason || null,
      },
    });

    res.json({ success: true, decision });
  } catch (error) {
    console.error('[API] /decisions error:', error);
    res.status(500).json({ error: 'Failed to record decision' });
  }
});

/**
 * Get Recent Meal Decisions
 * GET /api/decisions
 */
apiRouter.get('/decisions', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const limit = parseInt(req.query.limit as string) || 20;
    const decisions = await prisma.mealDecision.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.json(decisions);
  } catch (error) {
    console.error('[API] GET /decisions error:', error);
    res.status(500).json({ error: 'Failed to fetch decisions' });
  }
});

/**
 * Pantry Items CRUD
 * GET /api/pantry
 * POST /api/pantry
 */
apiRouter.get('/pantry', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const items = await prisma.pantryItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
    });
    res.json(items);
  } catch (error) {
    console.error('[API] GET /pantry error:', error);
    res.status(500).json({ error: 'Failed to fetch pantry items' });
  }
});

apiRouter.post('/pantry', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const items = req.body?.items;

    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Please provide items array.' });
      return;
    }

    // Replace user's pantry items cleanly (supports empty array when kitchen is cleared)
    await prisma.pantryItem.deleteMany({
      where: { userId: user.id },
    });

    const validItems = items.filter((item: any) => item && typeof item.name === 'string' && item.name.trim().length > 0);
    if (validItems.length > 0) {
      await prisma.pantryItem.createMany({
        data: validItems.map(
          (item: {
            name: string;
            category?: string;
            quantity?: string | null;
            unit?: string | null;
            spoilDays?: number | null;
          }) => ({
            userId: user.id,
            name: item.name.trim(),
            category: item.category || 'pantryStaples',
            quantity: item.quantity ? String(item.quantity).trim() : null,
            unit: item.unit ? String(item.unit).trim() : null,
            spoilDays:
              typeof item.spoilDays === 'number' && Number.isFinite(item.spoilDays)
                ? Math.max(1, Math.round(item.spoilDays))
                : null,
          })
        ),
      });
    }

    const savedItems = await prisma.pantryItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
    });

    res.json({ success: true, count: savedItems.length, items: savedItems });
  } catch (error) {
    console.error('[API] POST /pantry error:', error);
    res.status(500).json({ error: 'Failed to save pantry items' });
  }
});

/**
 * Helper to load complete connected kitchen state for a guest or signed-in account
 */
async function buildFullKitchenState(userId: string, req: Request) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      tasteProfile: true,
      pantryItems: { orderBy: { addedAt: 'desc' } },
      calendarEntries: { orderBy: [{ dateKey: 'desc' }, { createdAt: 'desc' }], take: 180 },
      savedMeals: { orderBy: { savedAt: 'desc' }, take: 100 },
      mealDecisions: { orderBy: { createdAt: 'desc' }, take: 80 },
      mamaMemories: { orderBy: { createdAt: 'desc' }, take: 60 },
      itemPrices: { orderBy: { updatedAt: 'desc' }, take: 200 },
    },
  });
  if (!user) return null;

  return {
    actor: {
      id: user.id,
      isGuest: Boolean((req as AuthRequest).isGuest || !user.email),
      guestId: user.guestId || (req as AuthRequest).guestId || null,
      email: user.email,
      name: user.name,
      country: user.country,
      countryName: user.countryName,
      currencyCode: user.currencyCode,
      currencySymbol: user.currencySymbol,
      weeklyBudget: user.weeklyBudget,
      spentThisWeek: user.spentThisWeek,
      bodyGoal: user.bodyGoal || 'balanced',
      scansUsed: user.scansUsed || 0,
      isPro: Boolean(user.isPro),
    },
    tasteProfile: user.tasteProfile || null,
    pantry: user.pantryItems,
    calendar: user.calendarEntries,
    savedMeals: user.savedMeals,
    decisions: user.mealDecisions,
    memories: user.mamaMemories,
    itemPrices: user.itemPrices,
  };
}

/**
 * Unified Persistent Kitchen State (works identically for guests & signed-in accounts)
 * GET /api/kitchen/state
 */
apiRouter.get('/kitchen/state', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const state = await buildFullKitchenState(user.id, req);
    res.json({ success: true, ...state });
  } catch (error) {
    console.error('[API] GET /kitchen/state error:', error);
    res.status(500).json({ error: 'Failed to load kitchen state' });
  }
});

/**
 * Atomic Partial Update of Kitchen State
 * PATCH /api/kitchen/state
 */
apiRouter.patch('/kitchen/state', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const {
      bodyGoal,
      incrementScans,
      scansUsed,
      preferences,
      pantry,
      calendarEntry,
      deleteCalendarId,
      memory,
      deleteMemoryId,
      decision,
      deleteDecisionId,
    } = req.body || {};

    const userUpdate: Record<string, unknown> = {};
    if (typeof bodyGoal === 'string' && bodyGoal.trim()) {
      userUpdate.bodyGoal = user.isPro ? bodyGoal.trim() : 'balanced';
    }
    // Security: never allow client PATCH payloads to reset scansUsed or self-grant Pro.
    if (incrementScans === true) {
      userUpdate.scansUsed = (user.scansUsed || 0) + 1;
    }

    if (preferences && typeof preferences === 'object') {
      if (preferences.country) userUpdate.country = String(preferences.country);
      if (preferences.countryName) userUpdate.countryName = String(preferences.countryName);
      if (preferences.currencyCode) userUpdate.currencyCode = String(preferences.currencyCode);
      if (preferences.currencySymbol) userUpdate.currencySymbol = String(preferences.currencySymbol);
      if (preferences.weeklyBudget !== undefined) {
        userUpdate.weeklyBudget = Number(preferences.weeklyBudget);
      }
      if (preferences.spentThisWeek !== undefined) {
        userUpdate.spentThisWeek = Number(preferences.spentThisWeek);
      }

      if (
        preferences.cuisineAnchor ||
        preferences.cookingGear ||
        preferences.timeLimitMinutes ||
        Array.isArray(preferences.dietaryRestrictions)
      ) {
        await prisma.tasteProfile.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            cuisineAnchor: preferences.cuisineAnchor || 'african_caribbean',
            cuisineLabel: preferences.cuisineLabel || 'African & Caribbean',
            cookingGear: preferences.cookingGear || 'one_pan',
            cookingGearLabel: preferences.cookingGearLabel || '1 Pan & Burner',
            timeLimitMinutes: Number(preferences.timeLimitMinutes) || 25,
            timeLimitLabel: preferences.timeLimitLabel || 'Under 25 mins',
            stapleBase: preferences.stapleBase || 'rice',
            stapleBaseLabel: preferences.stapleBaseLabel || 'Rice & Grains',
            spiceLevel: preferences.spiceLevel || 'warm',
            dietaryRestrictions: Array.isArray(preferences.dietaryRestrictions)
              ? preferences.dietaryRestrictions
              : [],
          },
          update: {
            ...(preferences.cuisineAnchor ? { cuisineAnchor: preferences.cuisineAnchor } : {}),
            ...(preferences.cookingGear ? { cookingGear: preferences.cookingGear } : {}),
            ...(preferences.timeLimitMinutes
              ? { timeLimitMinutes: Number(preferences.timeLimitMinutes) }
              : {}),
            ...(Array.isArray(preferences.dietaryRestrictions)
              ? { dietaryRestrictions: preferences.dietaryRestrictions }
              : {}),
          },
        });
      }
    }

    if (Object.keys(userUpdate).length > 0) {
      await prisma.user.update({
        where: { id: user.id },
        data: userUpdate,
      });
    }

    if (Array.isArray(pantry)) {
      await prisma.pantryItem.deleteMany({ where: { userId: user.id } });
      const valid = pantry.filter(
        (item: any) => item && typeof item.name === 'string' && item.name.trim().length > 0
      );
      if (valid.length > 0) {
        await prisma.pantryItem.createMany({
          data: valid.map((item: any) => ({
            userId: user.id,
            name: String(item.name).trim(),
            category: typeof item.category === 'string' ? item.category : 'pantryStaples',
            quantity: item.quantity ? String(item.quantity).trim() : null,
            unit: item.unit ? String(item.unit).trim() : null,
            spoilDays:
              typeof item.spoilDays === 'number' && Number.isFinite(item.spoilDays)
                ? Math.max(1, Math.round(item.spoilDays))
                : null,
          })),
        });
      }
    }

    if (typeof deleteCalendarId === 'string' && deleteCalendarId.trim()) {
      await prisma.calendarEntry.deleteMany({
        where: { userId: user.id, id: deleteCalendarId.trim() },
      });
    }

    if (calendarEntry && typeof calendarEntry === 'object' && calendarEntry.dishTitle && calendarEntry.dateKey) {
      const status =
        calendarEntry.status === 'cooked' || calendarEntry.status === 'ordered'
          ? calendarEntry.status
          : 'planned';
      const source = calendarEntry.source === 'outside' ? 'outside' : 'home';
      const customCalId =
        typeof calendarEntry.id === 'string' && calendarEntry.id.trim()
          ? calendarEntry.id.trim().slice(0, 64)
          : undefined;
      if (customCalId) {
        await prisma.calendarEntry.deleteMany({
          where: { userId: user.id, id: customCalId },
        });
      }
      await prisma.calendarEntry.create({
        data: {
          ...(customCalId ? { id: customCalId } : {}),
          userId: user.id,
          dateKey: String(calendarEntry.dateKey),
          mealId: calendarEntry.mealId ? String(calendarEntry.mealId) : null,
          dishTitle: String(calendarEntry.dishTitle).trim(),
          status,
          source,
          goalDelta: Number(calendarEntry.goalDelta) || 34,
          verdictTag: calendarEntry.verdictTag ? String(calendarEntry.verdictTag) : null,
          cookTimeMinutes:
            typeof calendarEntry.cookTimeMinutes === 'number'
              ? Math.round(calendarEntry.cookTimeMinutes)
              : null,
          ingredients: calendarEntry.ingredients ?? undefined,
        },
      });
    }

    if (typeof deleteMemoryId === 'string' && deleteMemoryId.trim()) {
      await prisma.mamaMemory.deleteMany({
        where: { userId: user.id, id: deleteMemoryId.trim() },
      });
    }

    if (memory && typeof memory === 'object' && typeof memory.text === 'string' && memory.text.trim()) {
      const cleanText = memory.text.trim().slice(0, 280);
      const customMemId =
        typeof memory.id === 'string' && memory.id.trim()
          ? memory.id.trim().slice(0, 64)
          : undefined;
      const exists = await prisma.mamaMemory.findFirst({
        where: {
          userId: user.id,
          ...(customMemId ? { OR: [{ id: customMemId }, { text: cleanText }] } : { text: cleanText }),
        },
        select: { id: true },
      });
      if (!exists) {
        await prisma.mamaMemory.create({
          data: {
            ...(customMemId ? { id: customMemId } : {}),
            userId: user.id,
            kind: typeof memory.kind === 'string' ? memory.kind : 'note',
            text: cleanText,
          },
        });
      }
    }

    if (typeof deleteDecisionId === 'string' && deleteDecisionId.trim()) {
      await prisma.mealDecision.deleteMany({
        where: { userId: user.id, id: deleteDecisionId.trim() },
      });
    }

    if (decision && typeof decision === 'object' && decision.dishTitle) {
      const customDecId =
        typeof decision.id === 'string' && decision.id.trim()
          ? decision.id.trim().slice(0, 64)
          : undefined;
      if (customDecId) {
        await prisma.mealDecision.deleteMany({
          where: { userId: user.id, id: customDecId },
        });
      }
      await prisma.mealDecision.create({
        data: {
          ...(customDecId ? { id: customDecId } : {}),
          userId: user.id,
          dishId: decision.dishId ? String(decision.dishId) : 'dish-unknown',
          dishTitle: String(decision.dishTitle).trim(),
          action: decision.action ? String(decision.action) : 'cooked',
          mealCost: Number(decision.mealCost) || 0,
          passReason: decision.passReason ? String(decision.passReason) : null,
        },
      });
    }

    const state = await buildFullKitchenState(user.id, req);
    res.json({ success: true, ...state });
  } catch (error) {
    console.error('[API] PATCH /kitchen/state error:', error);
    res.status(500).json({ error: 'Failed to update kitchen state' });
  }
});

/**
 * Replace / Save Editable Pantry List
 * PUT /api/kitchen/pantry
 */
apiRouter.put('/kitchen/pantry', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const items = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!items) {
      res.status(400).json({ error: 'items array is required.' });
      return;
    }

    await prisma.pantryItem.deleteMany({ where: { userId: user.id } });
    const valid = items.filter(
      (item: any) => item && typeof item.name === 'string' && item.name.trim().length > 0
    );
    if (valid.length > 0) {
      await prisma.pantryItem.createMany({
        data: valid.map((item: any) => ({
          userId: user.id,
          name: String(item.name).trim(),
          category: typeof item.category === 'string' ? item.category : 'pantryStaples',
          quantity: item.quantity ? String(item.quantity).trim() : null,
          unit: item.unit ? String(item.unit).trim() : null,
          spoilDays:
            typeof item.spoilDays === 'number' && Number.isFinite(item.spoilDays)
              ? Math.max(1, Math.round(item.spoilDays))
              : null,
        })),
      });
    }

    const saved = await prisma.pantryItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
    });
    res.json({ success: true, items: saved });
  } catch (error) {
    console.error('[API] PUT /kitchen/pantry error:', error);
    res.status(500).json({ error: 'Failed to update pantry' });
  }
});

/**
 * Calendar Entries CRUD
 * GET /api/kitchen/calendar
 * POST /api/kitchen/calendar
 * DELETE /api/kitchen/calendar/:id
 */
apiRouter.get('/kitchen/calendar', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const entries = await prisma.calendarEntry.findMany({
      where: { userId: user.id },
      orderBy: [{ dateKey: 'desc' }, { createdAt: 'desc' }],
      take: 180,
    });
    res.json({ entries });
  } catch (error) {
    console.error('[API] GET /kitchen/calendar error:', error);
    res.status(500).json({ error: 'Failed to fetch calendar entries' });
  }
});

apiRouter.post('/kitchen/calendar', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const {
      dateKey,
      mealId,
      dishTitle,
      status = 'planned',
      source = 'home',
      goalDelta = 34,
      verdictTag,
      cookTimeMinutes,
      ingredients,
    } = req.body || {};

    if (!dateKey || !dishTitle) {
      res.status(400).json({ error: 'dateKey and dishTitle are required.' });
      return;
    }

    const entry = await prisma.calendarEntry.create({
      data: {
        userId: user.id,
        dateKey: String(dateKey),
        mealId: mealId ? String(mealId) : null,
        dishTitle: String(dishTitle).trim(),
        status: status === 'cooked' || status === 'ordered' ? status : 'planned',
        source: source === 'outside' ? 'outside' : 'home',
        goalDelta: Number(goalDelta) || 34,
        verdictTag: verdictTag ? String(verdictTag) : null,
        cookTimeMinutes: typeof cookTimeMinutes === 'number' ? Math.round(cookTimeMinutes) : null,
        ingredients: ingredients ?? undefined,
      },
    });
    res.json({ success: true, entry });
  } catch (error) {
    console.error('[API] POST /kitchen/calendar error:', error);
    res.status(500).json({ error: 'Failed to create calendar entry' });
  }
});

apiRouter.delete('/kitchen/calendar/:id', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const id = String(req.params.id || '');
    await prisma.calendarEntry.deleteMany({
      where: { userId: user.id, id },
    });
    res.json({ success: true, removedId: id });
  } catch (error) {
    console.error('[API] DELETE /kitchen/calendar/:id error:', error);
    res.status(500).json({ error: 'Failed to remove calendar entry' });
  }
});

/**
 * Mama Memories CRUD
 * GET /api/kitchen/memories
 * POST /api/kitchen/memories
 */
apiRouter.get('/kitchen/memories', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const memories = await prisma.mamaMemory.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    res.json({ memories });
  } catch (error) {
    console.error('[API] GET /kitchen/memories error:', error);
    res.status(500).json({ error: 'Failed to fetch memories' });
  }
});

apiRouter.post('/kitchen/memories', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 280) : '';
    const kind = typeof req.body?.kind === 'string' ? req.body.kind.trim() : 'note';
    if (!text) {
      res.status(400).json({ error: 'Memory text is required.' });
      return;
    }
    const existing = await prisma.mamaMemory.findFirst({
      where: { userId: user.id, text },
    });
    const memory =
      existing ||
      (await prisma.mamaMemory.create({
        data: { userId: user.id, kind, text },
      }));
    res.json({ success: true, memory });
  } catch (error) {
    console.error('[API] POST /kitchen/memories error:', error);
    res.status(500).json({ error: 'Failed to save memory' });
  }
});

/**
 * User-Saved Market Prices per (itemKey, unit, country, currencyCode)
 * GET /api/kitchen/prices
 * PUT /api/kitchen/prices
 * DELETE /api/kitchen/prices
 */
apiRouter.get('/kitchen/prices', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const prices = await prisma.userItemPrice.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    res.json({ success: true, prices });
  } catch (error) {
    console.error('[API] GET /kitchen/prices error:', error);
    res.status(500).json({ error: 'Failed to fetch saved item prices' });
  }
});

apiRouter.put('/kitchen/prices', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const { itemKey, itemName, unit, country, currencyCode, unitPrice } = req.body || {};

    const cleanKey = typeof itemKey === 'string' ? itemKey.trim().toLowerCase().slice(0, 64) : '';
    const cleanName = typeof itemName === 'string' ? itemName.trim().slice(0, 80) : cleanKey;
    const cleanUnit = typeof unit === 'string' ? unit.trim().toLowerCase().slice(0, 24) : 'portion';
    const cleanCountry = typeof country === 'string' ? country.trim().toUpperCase().slice(0, 4) : '';
    const cleanCurrency =
      typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase().slice(0, 8) : '';
    const numericPrice = Number(unitPrice);

    if (
      !cleanKey ||
      !cleanCountry ||
      !cleanCurrency ||
      !Number.isFinite(numericPrice) ||
      numericPrice <= 0
    ) {
      res.status(400).json({
        error: 'Valid itemKey, country, currencyCode, and positive unitPrice are required.',
      });
      return;
    }

    const saved = await prisma.userItemPrice.upsert({
      where: {
        userId_itemKey_unit_country_currencyCode: {
          userId: user.id,
          itemKey: cleanKey,
          unit: cleanUnit,
          country: cleanCountry,
          currencyCode: cleanCurrency,
        },
      },
      create: {
        userId: user.id,
        itemKey: cleanKey,
        itemName: cleanName || cleanKey,
        unit: cleanUnit,
        country: cleanCountry,
        currencyCode: cleanCurrency,
        unitPrice: numericPrice,
      },
      update: {
        itemName: cleanName || cleanKey,
        unitPrice: numericPrice,
      },
    });

    const prices = await prisma.userItemPrice.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    res.json({ success: true, saved, prices });
  } catch (error) {
    console.error('[API] PUT /kitchen/prices error:', error);
    res.status(500).json({ error: 'Failed to save item price' });
  }
});

apiRouter.delete('/kitchen/prices', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const { itemKey, unit, country, currencyCode } = req.body || req.query || {};
    const cleanKey = typeof itemKey === 'string' ? itemKey.trim().toLowerCase() : '';
    const cleanCountry = typeof country === 'string' ? country.trim().toUpperCase() : '';

    if (!cleanKey || !cleanCountry) {
      res.status(400).json({ error: 'itemKey and country are required to reset a price.' });
      return;
    }

    await prisma.userItemPrice.deleteMany({
      where: {
        userId: user.id,
        itemKey: cleanKey,
        country: cleanCountry,
        ...(typeof unit === 'string' && unit.trim() ? { unit: unit.trim().toLowerCase() } : {}),
        ...(typeof currencyCode === 'string' && currencyCode.trim()
          ? { currencyCode: currencyCode.trim().toUpperCase() }
          : {}),
      },
    });

    const prices = await prisma.userItemPrice.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    res.json({ success: true, prices });
  } catch (error) {
    console.error('[API] DELETE /kitchen/prices error:', error);
    res.status(500).json({ error: 'Failed to reset saved item price' });
  }
});

/**
 * Increment persistent scan counter for guest or signed-in user
 * POST /api/kitchen/scan-used
 */
apiRouter.post('/kitchen/scan-used', async (req: Request, res: Response) => {
  try {
    const user = await getTargetUser(req);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { scansUsed: (user.scansUsed || 0) + 1 },
      select: { id: true, scansUsed: true, isPro: true },
    });
    res.json({ success: true, scansUsed: updated.scansUsed, isPro: updated.isPro });
  } catch (error) {
    console.error('[API] POST /kitchen/scan-used error:', error);
    res.status(500).json({ error: 'Failed to update scan counter' });
  }
});

let pushTableReady = false;
async function ensurePushDeviceTable() {
  if (pushTableReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PushDevice" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT,
      "platform" TEXT NOT NULL,
      "tokenOrEndpoint" TEXT NOT NULL UNIQUE,
      "p256dh" TEXT,
      "auth" TEXT,
      "country" TEXT NOT NULL DEFAULT 'US',
      "enabled" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  pushTableReady = true;
}

/**
 * Register Mobile (Expo Push Token) or Web (Service Worker Push Subscription)
 * POST /api/push/register
 */
apiRouter.post('/push/register', async (req: Request, res: Response) => {
  try {
    await ensurePushDeviceTable();
    const userId = (req as AuthRequest).userId || null;
    const {
      platform = 'web',
      expoPushToken,
      endpoint,
      keys,
      country = 'US',
    } = req.body || {};

    const tokenOrEndpoint =
      typeof expoPushToken === 'string' && expoPushToken.trim()
        ? expoPushToken.trim()
        : typeof endpoint === 'string' && endpoint.trim()
        ? endpoint.trim()
        : '';

    if (!tokenOrEndpoint) {
      res.status(400).json({ error: 'Missing push token or web push endpoint.' });
      return;
    }

    const id = `pd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const p256dh = typeof keys?.p256dh === 'string' ? keys.p256dh : null;
    const auth = typeof keys?.auth === 'string' ? keys.auth : null;
    const cleanPlatform = ['ios', 'android', 'web'].includes(String(platform))
      ? String(platform)
      : 'web';
    const cleanCountry = String(country || 'US').slice(0, 4).toUpperCase();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "PushDevice" ("id", "userId", "platform", "tokenOrEndpoint", "p256dh", "auth", "country", "enabled", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, CURRENT_TIMESTAMP)
       ON CONFLICT ("tokenOrEndpoint") DO UPDATE SET
         "userId" = COALESCE(EXCLUDED."userId", "PushDevice"."userId"),
         "platform" = EXCLUDED."platform",
         "p256dh" = COALESCE(EXCLUDED."p256dh", "PushDevice"."p256dh"),
         "auth" = COALESCE(EXCLUDED."auth", "PushDevice"."auth"),
         "country" = EXCLUDED."country",
         "enabled" = true,
         "updatedAt" = CURRENT_TIMESTAMP;`,
      id,
      userId,
      cleanPlatform,
      tokenOrEndpoint,
      p256dh,
      auth,
      cleanCountry
    );

    res.json({ success: true, platform: cleanPlatform });
  } catch (error) {
    console.error('[API] POST /push/register error:', error);
    res.status(500).json({ error: 'Failed to register push device' });
  }
});

/**
 * Unregister Mobile or Web Push Device
 * POST /api/push/unregister
 */
apiRouter.post('/push/unregister', async (req: Request, res: Response) => {
  try {
    await ensurePushDeviceTable();
    const { expoPushToken, endpoint } = req.body || {};
    const target =
      typeof expoPushToken === 'string' && expoPushToken.trim()
        ? expoPushToken.trim()
        : typeof endpoint === 'string' && endpoint.trim()
        ? endpoint.trim()
        : '';

    if (target) {
      await prisma.$executeRawUnsafe(
        `UPDATE "PushDevice" SET "enabled" = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "tokenOrEndpoint" = $1;`,
        target
      );
    }
    res.json({ success: true });
  } catch (error) {
    console.error('[API] POST /push/unregister error:', error);
    res.status(500).json({ error: 'Failed to unregister push device' });
  }
});
