import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { ensureKitchenPersistenceSchema } from '../db/kitchenSchema.js';

export const paddleInternalRouter = Router();

const MONTHLY_PRICE_ID = (
  process.env.PADDLE_PRICE_MONTHLY || 'pri_01mb0z5654z0mhhfscegb3kjgk'
).trim();
const YEARLY_PRICE_ID = (
  process.env.PADDLE_PRICE_YEARLY || 'pri_01mb0zczh8fq16szm9fey04x27'
).trim();

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'RWF', 'XOF', 'XAF']);

function verifyInternalAuth(req: Request): boolean {
  const configured = (process.env.MAMA_ADMIN_KEY || process.env.PADDLE_INTERNAL_SECRET || '').trim();
  if (configured.length < 8) return false;
  const provided = String(req.header('X-Mama-Admin-Key') || '').trim();
  if (!provided) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolvePlanFromData(data: Record<string, unknown>): 'monthly' | 'yearly' | null {
  const custom = (data.custom_data || {}) as Record<string, unknown>;
  if (custom.plan === 'yearly' || custom.plan === 'monthly') return custom.plan;
  const items = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  for (const item of items) {
    const price = (item.price || {}) as Record<string, unknown>;
    const priceId = String(price.id || item.price_id || '');
    if (priceId === YEARLY_PRICE_ID) return 'yearly';
    if (priceId === MONTHLY_PRICE_ID) return 'monthly';
    const cycle = (price.billing_cycle || {}) as Record<string, unknown>;
    if (cycle.interval === 'year') return 'yearly';
    if (cycle.interval === 'month') return 'monthly';
  }
  return null;
}

function estimateUsdFromTransaction(data: Record<string, unknown>): {
  amountMinor: number;
  currency: string;
  amountUsd: number;
} {
  const currency = String(data.currency_code || 'USD').toUpperCase();
  const details = (data.details || {}) as Record<string, unknown>;
  const totals = (details.totals || {}) as Record<string, unknown>;
  const rawTotal = String(totals.grand_total ?? totals.total ?? '0').trim();
  const parsed = Number.parseInt(rawTotal, 10);
  const amountMinor = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  const divisor = ZERO_DECIMAL_CURRENCIES.has(currency) ? 1 : 100;
  const major = amountMinor / divisor;

  // Approximate USD conversion for dashboard rollup when buyer checks out in non-USD currency
  const RATES_TO_USD: Record<string, number> = {
    USD: 1,
    GBP: 1.27,
    EUR: 1.08,
    CAD: 0.72,
    AUD: 0.65,
    NGN: 1 / 1550,
    GHS: 1 / 15.2,
    KES: 1 / 129,
    ZAR: 1 / 18.2,
    INR: 1 / 84,
  };
  const rate = RATES_TO_USD[currency] ?? 1;
  const amountUsd = Number((major * rate).toFixed(2));
  return { amountMinor, currency, amountUsd };
}

/**
 * POST /api/internal/paddle/webhook
 * Receives HMAC-verified Paddle Billing v2 events forwarded from Cloudflare/Next.js edge route.
 */
paddleInternalRouter.post('/webhook', async (req: Request, res: Response) => {
  if (!verifyInternalAuth(req)) {
    res.status(401).json({ error: 'Unauthorized internal webhook call.' });
    return;
  }

  if (!process.env.DATABASE_URL) {
    res.status(503).json({ error: 'DATABASE_URL not configured.' });
    return;
  }

  const eventId = String(req.body?.eventId || '').trim();
  const eventType = String(req.body?.eventType || '').trim();
  const data = (req.body?.data || {}) as Record<string, unknown>;

  if (!eventType) {
    res.status(400).json({ error: 'Missing eventType.' });
    return;
  }

  try {
    await ensureKitchenPersistenceSchema();

    const custom = (data.custom_data || {}) as Record<string, unknown>;
    const customerId = typeof data.customer_id === 'string' ? data.customer_id.trim() : null;
    const subscriptionId =
      eventType.startsWith('subscription.') && typeof data.id === 'string'
        ? data.id.trim()
        : typeof data.subscription_id === 'string'
        ? data.subscription_id.trim()
        : null;
    const customUserId =
      typeof custom.userId === 'string' && custom.userId.trim() ? custom.userId.trim() : null;
    const customEmail =
      typeof custom.email === 'string' && custom.email.includes('@')
        ? custom.email.trim().toLowerCase()
        : null;
    const customerObj = (data.customer || {}) as Record<string, unknown>;
    const customerEmail =
      typeof customerObj.email === 'string' && customerObj.email.includes('@')
        ? customerObj.email.trim().toLowerCase()
        : null;
    const email = customEmail || customerEmail;
    const plan = resolvePlanFromData(data);

    // Resolve matching user record by id, paddleCustomerId, paddleSubscriptionId, or email
    let targetUser: { id: string; email: string | null; isPro: boolean } | null = null;
    if (customUserId) {
      targetUser = await prisma.user.findUnique({
        where: { id: customUserId },
        select: { id: true, email: true, isPro: true },
      });
    }
    if (!targetUser && subscriptionId) {
      const rows = await prisma.$queryRawUnsafe<
        Array<{ id: string; email: string | null; isPro: boolean }>
      >(
        `SELECT "id", "email", "isPro" FROM "User" WHERE "paddleSubscriptionId" = $1 LIMIT 1;`,
        subscriptionId
      );
      targetUser = rows[0] || null;
    }
    if (!targetUser && customerId) {
      const rows = await prisma.$queryRawUnsafe<
        Array<{ id: string; email: string | null; isPro: boolean }>
      >(
        `SELECT "id", "email", "isPro" FROM "User" WHERE "paddleCustomerId" = $1 LIMIT 1;`,
        customerId
      );
      targetUser = rows[0] || null;
    }
    if (!targetUser && email) {
      targetUser = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true, email: true, isPro: true },
      });
    }

    let updatedPro: boolean | null = null;

    if (eventType.startsWith('subscription.')) {
      const status = String(data.status || '').toLowerCase();
      const active =
        status === 'active' ||
        status === 'trialing' ||
        eventType === 'subscription.activated' ||
        eventType === 'subscription.resumed';
      const inactive =
        status === 'canceled' ||
        status === 'paused' ||
        eventType === 'subscription.canceled' ||
        eventType === 'subscription.paused';

      const currentPeriod = (data.current_billing_period || {}) as Record<string, unknown>;
      const endsAtRaw =
        typeof currentPeriod.ends_at === 'string' ? currentPeriod.ends_at : null;
      const endsAt = endsAtRaw ? new Date(endsAtRaw) : null;

      if (targetUser && (active || inactive)) {
        updatedPro = active ? true : false;
        await prisma.$executeRawUnsafe(
          `UPDATE "User"
           SET "isPro" = $1,
               "paddleCustomerId" = COALESCE($2, "paddleCustomerId"),
               "paddleSubscriptionId" = COALESCE($3, "paddleSubscriptionId"),
               "proPlan" = COALESCE($4, "proPlan"),
               "proExpiresAt" = COALESCE($5, "proExpiresAt"),
               "updatedAt" = NOW()
           WHERE "id" = $6;`,
          updatedPro,
          customerId,
          subscriptionId,
          plan,
          endsAt && !Number.isNaN(endsAt.getTime()) ? endsAt : null,
          targetUser.id
        );
      }
    }

    if (eventType === 'transaction.completed') {
      const { amountMinor, currency, amountUsd } = estimateUsdFromTransaction(data);
      const txnId = String(data.id || eventId || `txn_${Date.now()}`);
      const todayKey = new Date().toISOString().slice(0, 10);

      await prisma.$executeRawUnsafe(
        `INSERT INTO "PaymentEvent"
           ("id", "userId", "email", "provider", "plan", "amountMinor", "amountUsd", "currency", "status", "dateKey", "paddleCustomerId", "paddleSubscriptionId", "createdAt")
         VALUES
           ($1, $2, $3, 'paddle', $4, $5, $6, $7, 'completed', $8, $9, $10, NOW())
         ON CONFLICT ("id") DO NOTHING;`,
        txnId,
        targetUser?.id || null,
        targetUser?.email || email || null,
        plan || (amountUsd >= 6 ? 'yearly' : 'monthly'),
        amountMinor,
        amountUsd,
        currency,
        todayKey,
        customerId,
        subscriptionId
      );

      if (targetUser) {
        updatedPro = true;
        await prisma.$executeRawUnsafe(
          `UPDATE "User"
           SET "isPro" = true,
               "paddleCustomerId" = COALESCE($1, "paddleCustomerId"),
               "paddleSubscriptionId" = COALESCE($2, "paddleSubscriptionId"),
               "proPlan" = COALESCE($3, "proPlan"),
               "updatedAt" = NOW()
           WHERE "id" = $4;`,
          customerId,
          subscriptionId,
          plan || (amountUsd >= 6 ? 'yearly' : 'monthly'),
          targetUser.id
        );
      }
    }

    if (eventType === 'adjustment.created') {
      const action = String(data.action || '').toLowerCase();
      if (action === 'refund' || action === 'chargeback') {
        const adjId = String(data.id || eventId || `adj_${Date.now()}`);
        const txnId = typeof data.transaction_id === 'string' ? data.transaction_id : '';
        const { amountMinor, currency, amountUsd } = estimateUsdFromTransaction(data);
        const todayKey = new Date().toISOString().slice(0, 10);
        await prisma.$executeRawUnsafe(
          `INSERT INTO "PaymentEvent"
             ("id", "userId", "email", "provider", "plan", "amountMinor", "amountUsd", "currency", "status", "dateKey", "paddleCustomerId", "paddleSubscriptionId", "createdAt")
           VALUES
             ($1, $2, $3, 'paddle', NULL, $4, $5, $6, $7, $8, $9, $10, NOW())
           ON CONFLICT ("id") DO NOTHING;`,
          adjId,
          targetUser?.id || null,
          targetUser?.email || email || null,
          -Math.abs(amountMinor),
          -Math.abs(amountUsd),
          currency,
          action,
          todayKey,
          customerId,
          subscriptionId
        );
        if (targetUser && txnId) {
          updatedPro = false;
          await prisma.$executeRawUnsafe(
            `UPDATE "User" SET "isPro" = false, "updatedAt" = NOW() WHERE "id" = $1;`,
            targetUser.id
          );
        }
      }
    }

    res.json({
      ok: true,
      eventType,
      matchedUser: Boolean(targetUser),
      updatedPro,
    });
  } catch (err) {
    console.error('[PaddleInternal] Webhook processing error:', err);
    res.status(500).json({ error: 'Failed to process Paddle event.' });
  }
});
