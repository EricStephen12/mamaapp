import { prisma } from './prisma.js';

const GUEST_ID_REGEX = /^guest_[a-z0-9_-]{12,64}$/i;

export function isValidGuestId(raw: unknown): raw is string {
  return typeof raw === 'string' && GUEST_ID_REGEX.test(raw.trim());
}

const COUNTRY_DEFAULTS: Record<
  string,
  { countryName: string; currencyCode: string; currencySymbol: string; weeklyBudget: number }
> = {
  NG: { countryName: 'Nigeria', currencyCode: 'NGN', currencySymbol: '₦', weeklyBudget: 35000 },
  US: { countryName: 'United States', currencyCode: 'USD', currencySymbol: '$', weeklyBudget: 75 },
  GB: { countryName: 'United Kingdom', currencyCode: 'GBP', currencySymbol: '£', weeklyBudget: 55 },
  CA: { countryName: 'Canada', currencyCode: 'CAD', currencySymbol: 'CA$', weeklyBudget: 95 },
  GH: { countryName: 'Ghana', currencyCode: 'GHS', currencySymbol: 'GH₵', weeklyBudget: 420 },
  KE: { countryName: 'Kenya', currencyCode: 'KES', currencySymbol: 'KSh', weeklyBudget: 4500 },
  ZA: { countryName: 'South Africa', currencyCode: 'ZAR', currencySymbol: 'R', weeklyBudget: 900 },
};

export function getCountryDefaults(code?: string) {
  const clean = (code || 'US').trim().toUpperCase().slice(0, 2);
  return {
    country: COUNTRY_DEFAULTS[clean] ? clean : 'US',
    ...(COUNTRY_DEFAULTS[clean] || COUNTRY_DEFAULTS.US),
  };
}

let schemaBootstrapped: Promise<void> | null = null;

/**
 * Idempotent SQL bootstrap so Neon Postgres always has guest persistence columns
 * and CalendarEntry / MamaMemory tables even before manual `prisma db push`.
 */
export async function ensureKitchenPersistenceSchema(): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  if (schemaBootstrapped) return schemaBootstrapped;

  schemaBootstrapped = (async () => {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "guestId" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "User_guestId_key" ON "User"("guestId");`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bodyGoal" TEXT NOT NULL DEFAULT 'balanced';`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "scansUsed" INTEGER NOT NULL DEFAULT 0;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isPro" BOOLEAN NOT NULL DEFAULT false;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "paddleCustomerId" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "paddleSubscriptionId" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "proPlan" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "proExpiresAt" TIMESTAMP(3);`
      );
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "PaymentEvent" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT REFERENCES "User"("id") ON DELETE SET NULL,
          "email" TEXT,
          "provider" TEXT NOT NULL DEFAULT 'paddle',
          "plan" TEXT,
          "amountMinor" INTEGER NOT NULL DEFAULT 0,
          "amountUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
          "currency" TEXT NOT NULL DEFAULT 'USD',
          "status" TEXT NOT NULL DEFAULT 'completed',
          "dateKey" TEXT NOT NULL,
          "paddleCustomerId" TEXT,
          "paddleSubscriptionId" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "PaymentEvent_dateKey_idx" ON "PaymentEvent"("dateKey");`
      );

      await prisma.$executeRawUnsafe(
        `ALTER TABLE "PantryItem" ADD COLUMN IF NOT EXISTS "unit" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "PantryItem" ADD COLUMN IF NOT EXISTS "spoilDays" INTEGER;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "PantryItem" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;`
      );

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CalendarEntry" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
          "dateKey" TEXT NOT NULL,
          "mealId" TEXT,
          "dishTitle" TEXT NOT NULL,
          "status" TEXT NOT NULL DEFAULT 'planned',
          "source" TEXT NOT NULL DEFAULT 'home',
          "goalDelta" INTEGER NOT NULL DEFAULT 34,
          "verdictTag" TEXT,
          "cookTimeMinutes" INTEGER,
          "ingredients" JSONB,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "CalendarEntry_userId_dateKey_idx" ON "CalendarEntry"("userId", "dateKey");`
      );

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "MamaMemory" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
          "kind" TEXT NOT NULL DEFAULT 'note',
          "text" TEXT NOT NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "MamaMemory_userId_createdAt_idx" ON "MamaMemory"("userId", "createdAt");`
      );

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "PushDevice" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT REFERENCES "User"("id") ON DELETE CASCADE,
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

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "ScanQuota" (
          "key" TEXT NOT NULL PRIMARY KEY,
          "count" INTEGER NOT NULL DEFAULT 0,
          "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "FunnelEvent" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "event" TEXT NOT NULL,
          "source" TEXT NOT NULL DEFAULT '/',
          "dateKey" TEXT NOT NULL,
          "itemCount" INTEGER,
          "country" TEXT,
          "city" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "FunnelEvent" ADD COLUMN IF NOT EXISTS "country" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "FunnelEvent" ADD COLUMN IF NOT EXISTS "city" TEXT;`
      );
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "FunnelEvent_dateKey_event_idx" ON "FunnelEvent"("dateKey", "event");`
      );
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "FunnelEvent_dateKey_country_idx" ON "FunnelEvent"("dateKey", "country");`
      );

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "UserItemPrice" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
          "itemKey" TEXT NOT NULL,
          "itemName" TEXT NOT NULL,
          "unit" TEXT NOT NULL,
          "country" TEXT NOT NULL,
          "currencyCode" TEXT NOT NULL,
          "unitPrice" DOUBLE PRECISION NOT NULL,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "UserItemPrice_userId_itemKey_unit_country_currencyCode_key" ON "UserItemPrice"("userId", "itemKey", "unit", "country", "currencyCode");`
      );
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "UserItemPrice_userId_country_idx" ON "UserItemPrice"("userId", "country");`
      );
    } catch (err) {
      schemaBootstrapped = null;
      console.warn('[KitchenSchema] Schema bootstrap warning:', (err as Error)?.message || err);
    }
  })();

  return schemaBootstrapped;
}

/**
 * Finds or creates an unclaimed guest User row (`email: null`) keyed by `guestId`.
 */
export async function findOrCreateGuestUser(guestId: string, countryHint?: string) {
  await ensureKitchenPersistenceSchema();
  const cleanGuestId = guestId.trim();
  const defaults = getCountryDefaults(countryHint);

  return prisma.user.upsert({
    where: { guestId: cleanGuestId },
    update: {},
    create: {
      guestId: cleanGuestId,
      email: null,
      name: 'Guest Chef',
      country: defaults.country,
      countryName: defaults.countryName,
      currencyCode: defaults.currencyCode,
      currencySymbol: defaults.currencySymbol,
      weeklyBudget: defaults.weeklyBudget,
      bodyGoal: 'balanced',
      scansUsed: 0,
      isPro: false,
    },
  });
}

/**
 * Transactionally merges an unclaimed guest User's pantry, calendar, saved meals,
 * decisions, memories, taste profile, and scan usage into an existing account User,
 * then deletes the temporary guest row.
 */
export async function mergeGuestIntoUser(
  guestId: string,
  targetUserId: string
): Promise<{ merged: boolean }> {
  if (!isValidGuestId(guestId) || !targetUserId) {
    return { merged: false };
  }
  await ensureKitchenPersistenceSchema();

  const cleanGuestId = guestId.trim();
  const guest = await prisma.user.findUnique({
    where: { guestId: cleanGuestId },
    include: {
      pantryItems: true,
      savedMeals: true,
      calendarEntries: true,
      mamaMemories: true,
      itemPrices: true,
      tasteProfile: true,
    },
  });

  // Never merge if guest row does not exist, is already the target, or already belongs to a registered email
  if (!guest || guest.id === targetUserId || guest.email !== null) {
    return { merged: false };
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: {
      pantryItems: true,
      savedMeals: true,
      calendarEntries: true,
      mamaMemories: true,
      itemPrices: true,
      tasteProfile: true,
    },
  });

  if (!target) {
    return { merged: false };
  }

  await prisma.$transaction(async (tx) => {
    // 1. Pantry items (dedupe by case-insensitive ingredient name)
    const targetPantryNames = new Set(target.pantryItems.map((p) => p.name.trim().toLowerCase()));
    const pantryIdsToMove = guest.pantryItems
      .filter((p) => !targetPantryNames.has(p.name.trim().toLowerCase()))
      .map((p) => p.id);
    if (pantryIdsToMove.length > 0) {
      await tx.pantryItem.updateMany({
        where: { id: { in: pantryIdsToMove } },
        data: { userId: target.id },
      });
    }

    // 2. Saved meals (dedupe by mealId or case-insensitive title)
    const targetSavedKeys = new Set(
      target.savedMeals.flatMap((m) => [m.mealId, m.title.trim().toLowerCase()])
    );
    const savedIdsToMove = guest.savedMeals
      .filter(
        (m) =>
          !targetSavedKeys.has(m.mealId) && !targetSavedKeys.has(m.title.trim().toLowerCase())
      )
      .map((m) => m.id);
    if (savedIdsToMove.length > 0) {
      await tx.savedMeal.updateMany({
        where: { id: { in: savedIdsToMove } },
        data: { userId: target.id },
      });
    }

    // 3. Calendar entries (dedupe by dateKey + dishTitle + status)
    const targetCalKeys = new Set(
      target.calendarEntries.map(
        (c) => `${c.dateKey}::${c.dishTitle.trim().toLowerCase()}::${c.status}`
      )
    );
    const calIdsToMove = guest.calendarEntries
      .filter(
        (c) =>
          !targetCalKeys.has(`${c.dateKey}::${c.dishTitle.trim().toLowerCase()}::${c.status}`)
      )
      .map((c) => c.id);
    if (calIdsToMove.length > 0) {
      await tx.calendarEntry.updateMany({
        where: { id: { in: calIdsToMove } },
        data: { userId: target.id },
      });
    }

    // 4. Mama memories (dedupe by case-insensitive text)
    const targetMemoryTexts = new Set(
      target.mamaMemories.map((m) => m.text.trim().toLowerCase())
    );
    const memoryIdsToMove = guest.mamaMemories
      .filter((m) => !targetMemoryTexts.has(m.text.trim().toLowerCase()))
      .map((m) => m.id);
    if (memoryIdsToMove.length > 0) {
      await tx.mamaMemory.updateMany({
        where: { id: { in: memoryIdsToMove } },
        data: { userId: target.id },
      });
    }

    // 5. Saved item prices (dedupe by itemKey + unit + country + currencyCode)
    const targetPriceKeys = new Set(
      target.itemPrices.map(
        (p) =>
          `${p.itemKey.toLowerCase()}::${p.unit.toLowerCase()}::${p.country.toUpperCase()}::${p.currencyCode.toUpperCase()}`
      )
    );
    const priceIdsToMove = guest.itemPrices
      .filter(
        (p) =>
          !targetPriceKeys.has(
            `${p.itemKey.toLowerCase()}::${p.unit.toLowerCase()}::${p.country.toUpperCase()}::${p.currencyCode.toUpperCase()}`
          )
      )
      .map((p) => p.id);
    if (priceIdsToMove.length > 0) {
      await tx.userItemPrice.updateMany({
        where: { id: { in: priceIdsToMove } },
        data: { userId: target.id },
      });
    }

    // 6. Meal decisions & push devices
    await tx.mealDecision.updateMany({
      where: { userId: guest.id },
      data: { userId: target.id },
    });
    await tx.pushDevice.updateMany({
      where: { userId: guest.id },
      data: { userId: target.id },
    });

    // 6. Taste profile (copy if target user hasn't set one yet)
    if (!target.tasteProfile && guest.tasteProfile) {
      await tx.tasteProfile.update({
        where: { id: guest.tasteProfile.id },
        data: { userId: target.id },
      });
    }

    // 7. Carry forward scan usage & goal if target was still on default
    await tx.user.update({
      where: { id: target.id },
      data: {
        scansUsed: Math.max(target.scansUsed || 0, guest.scansUsed || 0),
        ...(target.bodyGoal === 'balanced' && guest.bodyGoal !== 'balanced'
          ? { bodyGoal: guest.bodyGoal }
          : {}),
      },
    });

    // 8. Remove temporary guest row (cascades any remaining duplicates)
    await tx.user.delete({ where: { id: guest.id } });
  });

  return { merged: true };
}
