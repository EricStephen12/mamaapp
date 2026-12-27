import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { AI_CONFIG } from '../config/aiConfig.js';
import { prisma } from '../db/prisma.js';
import {
  ensureKitchenPersistenceSchema,
  findOrCreateGuestUser,
  isValidGuestId,
} from '../db/kitchenSchema.js';
import { GroqService } from '../services/groq.service.js';
import { parseOrSalvageJson } from '../utils/jsonSalvage.js';

export const mamaRouter = Router();

const JWT_SECRET = process.env.JWT_SECRET || 'mama-kitchen-secret-change-in-prod';
const IP_WINDOW_MS = 24 * 60 * 60 * 1000;

function utcDateKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeIpRaw(raw: string): string {
  const clean = raw.trim();
  if (!clean || clean === '::1' || clean === '::ffff:127.0.0.1' || clean === 'localhost') {
    return '127.0.0.1';
  }
  return clean.startsWith('::ffff:') ? clean.slice(7).slice(0, 64) : clean.slice(0, 64);
}

/**
 * Only trust `X-Mama-Client-Ip` when the caller proves it is our own web server
 * via `X-Mama-Proxy-Secret` matching `MAMA_INTERNAL_PROXY_SECRET` (constant-time).
 * Otherwise, ignore spoofable headers and fall back to Express `req.ip` (`trust proxy = 1`).
 */
function extractTrustedClientIp(req: Request): string {
  const expectedSecret = AI_CONFIG.internalProxySecret;
  const providedSecret = req.header('x-mama-proxy-secret')?.trim() || '';
  const proxyIp = req.header('x-mama-client-ip')?.trim() || '';

  if (expectedSecret.length >= 16 && providedSecret && proxyIp) {
    if (timingSafeEqualStr(providedSecret, expectedSecret)) {
      return normalizeIpRaw(proxyIp);
    }
  }

  return normalizeIpRaw(req.ip || '127.0.0.1');
}

function hashIpForQuota(req: Request): string {
  const salt = (process.env.SCAN_QUOTA_SALT || 'mama-dish-scan-quota-v1').trim();
  return crypto.createHash('sha256').update(`${salt}:${extractTrustedClientIp(req)}`).digest('hex');
}

export async function getIpDailyQuotaCount(ipHash: string): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  await ensureKitchenPersistenceSchema();
  const rows = await prisma.$queryRawUnsafe<Array<{ count: number; windowStart: Date }>>(
    `SELECT "count", "windowStart" FROM "ScanQuota" WHERE "key" = $1 LIMIT 1;`,
    `ip:${ipHash}`
  );
  const row = rows?.[0];
  if (!row) return 0;
  if (Date.now() - new Date(row.windowStart).getTime() > IP_WINDOW_MS) {
    return 0;
  }
  return Math.max(0, Number(row.count) || 0);
}

export async function getGlobalDailyQuotaCount(now = Date.now()): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  await ensureKitchenPersistenceSchema();
  const rows = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
    `SELECT "count" FROM "ScanQuota" WHERE "key" = $1 LIMIT 1;`,
    `global:${utcDateKey(now)}`
  );
  return Math.max(0, Number(rows?.[0]?.count) || 0);
}

async function incrementIpDailyQuota(ipHash: string): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  await ensureKitchenPersistenceSchema();
  const key = `ip:${ipHash}`;
  const cutoff = new Date(Date.now() - IP_WINDOW_MS);
  const rows = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
    `INSERT INTO "ScanQuota" ("key", "count", "windowStart", "updatedAt")
     VALUES ($1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT ("key") DO UPDATE
     SET "count" = CASE WHEN "ScanQuota"."windowStart" < $2 THEN 1 ELSE "ScanQuota"."count" + 1 END,
         "windowStart" = CASE WHEN "ScanQuota"."windowStart" < $2 THEN CURRENT_TIMESTAMP ELSE "ScanQuota"."windowStart" END,
         "updatedAt" = CURRENT_TIMESTAMP
     RETURNING "count";`,
    key,
    cutoff
  );
  return Math.max(0, Number(rows?.[0]?.count) || 1);
}

async function incrementGlobalDailyQuota(now = Date.now()): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  await ensureKitchenPersistenceSchema();
  const key = `global:${utcDateKey(now)}`;
  const rows = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
    `INSERT INTO "ScanQuota" ("key", "count", "windowStart", "updatedAt")
     VALUES ($1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT ("key") DO UPDATE
     SET "count" = "ScanQuota"."count" + 1,
         "updatedAt" = CURRENT_TIMESTAMP
     RETURNING "count";`,
    key
  );
  return Math.max(0, Number(rows?.[0]?.count) || 1);
}

async function resolveOptionalScanActor(req: Request) {
  if (!process.env.DATABASE_URL) return null;
  await ensureKitchenPersistenceSchema();

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, scansUsed: true, isPro: true, email: true },
      });
      if (user) return { ...user, isGuest: false };
    } catch {
      // Fall through to guest header if present
    }
  }

  const rawGuest = req.header('x-mama-guest-id');
  if (isValidGuestId(rawGuest)) {
    const countryHint = req.header('x-mama-country') || undefined;
    const guest = await findOrCreateGuestUser(rawGuest.trim(), countryHint);
    return {
      id: guest.id,
      scansUsed: guest.scansUsed || 0,
      isPro: Boolean(guest.isPro),
      email: guest.email,
      isGuest: true,
    };
  }

  return null;
}

/**
 * POST /api/mama/turn
 * Single unified Living Mama turn endpoint — executes rebuilt character + memory + live-screen prompt
 * and returns structured JSON (spokenReply, mood, actions[], plateCheck, newMemories, styleNoteUpdate).
 * Policy: Never extracts or accepts TikTok video frames (AI_CONFIG.allowTikTokFrameExtraction === false).
 */
mamaRouter.post('/turn', async (req: Request, res: Response) => {
  try {
    const { systemPrompt, userPrompt, maxTokens = 420 } = req.body || {};
    if (!systemPrompt || !userPrompt) {
      res.status(400).json({ error: 'systemPrompt and userPrompt are required' });
      return;
    }

    if (req.body?.videoFrames && !AI_CONFIG.allowTikTokFrameExtraction) {
      res.status(400).json({
        error: 'Video frame extraction is disabled; pass caption, ingredients, pantry, calendar, and memory text only.',
      });
      return;
    }

    const completion = await GroqService.proxyChatCompletion({
      messages: [
        { role: 'system', content: String(systemPrompt) },
        { role: 'user', content: String(userPrompt) },
      ],
      jsonMode: true,
      temperature: 0.68,
      maxTokens: Math.min(Number(maxTokens) || 420, 900),
      tier: 'fast',
    });

    const content = completion?.choices?.[0]?.message?.content;
    const parsed = typeof content === 'string' ? parseOrSalvageJson(content) : null;
    if (!parsed) {
      res.status(502).json({ error: 'Invalid structured Mama turn response' });
      return;
    }

    res.json({ success: true, result: parsed });
  } catch (error) {
    console.error('[API] /api/mama/turn error:', error);
    res.status(500).json({ error: 'Failed to execute Mama turn' });
  }
});

/**
 * POST /api/mama/scan
 * Multimodal Vision Scanner for Plates & Kitchen Ingredients
 * - Enforces AI_CONFIG.freeScanLimit (2 scans) server-side for guests and non-pro users.
 * - Uses AI_CONFIG.scanMaxTokens (1400) + parseOrSalvageJson so dense fridges/pantries never truncate.
 */
mamaRouter.post('/scan', async (req: Request, res: Response) => {
  try {
    const { imageBase64, systemPrompt, userPrompt, maxTokens } = req.body || {};
    if (!imageBase64 || !systemPrompt) {
      res.status(400).json({ error: 'imageBase64 and systemPrompt are required' });
      return;
    }

    const actor = await resolveOptionalScanActor(req);
    const limit = AI_CONFIG.freeScanLimit;
    const dailyIpCap = AI_CONFIG.dailyIpScanCap;
    const dailyGlobalCap = AI_CONFIG.dailyGlobalScanCap;
    const ipHash = hashIpForQuota(req);
    const [ipScansUsed, globalScansUsed] = await Promise.all([
      getIpDailyQuotaCount(ipHash),
      getGlobalDailyQuotaCount(),
    ]);
    const actorScansUsed = actor?.scansUsed || 0;

    // 1. Daily total cap protects OpenRouter credit across all users
    if (globalScansUsed >= dailyGlobalCap) {
      res.status(429).json({
        error:
          "Today's scan capacity is full. You can still add or edit your pantry manually — scanning resets tomorrow.",
        code: 'DAILY_CAP_REACHED',
        dailyCapReached: true,
        scansUsed: actorScansUsed,
        scansRemaining: actor?.isPro ? 999 : Math.max(0, limit - actorScansUsed),
        globalScansUsed,
        dailyGlobalCap,
      });
      return;
    }

    // 2. High carrier-NAT-safe daily IP cap stops network abuse without blocking strangers sharing a mobile IP
    if (ipScansUsed >= dailyIpCap) {
      res.status(429).json({
        error:
          'Too many scans from this network today. You can still add or edit your pantry manually or try again tomorrow.',
        code: 'IP_DAILY_CAP_REACHED',
        ipCapReached: true,
        scansUsed: actorScansUsed,
        scansRemaining: actor?.isPro ? 999 : Math.max(0, limit - actorScansUsed),
        ipScansUsed,
        dailyIpCap,
      });
      return;
    }

    // 3. Personal 2-scan free limit per guest/account (never applied per IP)
    if (!actor?.isPro && actorScansUsed >= limit) {
      res.status(429).json({
        error: `You have used your ${limit} free scans. Create an account or upgrade to scan more, or edit your pantry manually.`,
        code: 'SCAN_LIMIT_REACHED',
        limitReached: true,
        scansUsed: actorScansUsed,
        scansRemaining: 0,
      });
      return;
    }

    const dataUrl = String(imageBase64).startsWith('data:')
      ? String(imageBase64)
      : `data:image/jpeg;base64,${imageBase64}`;

    const resolvedMaxTokens = Math.min(
      2400,
      Math.max(600, Number(maxTokens) || AI_CONFIG.scanMaxTokens)
    );

    const completion = await GroqService.proxyChatCompletion({
      messages: [
        { role: 'system', content: String(systemPrompt) },
        {
          role: 'user',
          content: [
            { type: 'text', text: String(userPrompt || 'Analyze this food photo.') },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
      jsonMode: true,
      temperature: 0.3,
      maxTokens: resolvedMaxTokens,
    });

    const content = completion?.choices?.[0]?.message?.content;
    const parsed = typeof content === 'string' ? parseOrSalvageJson<Record<string, unknown>>(content) : null;
    if (!parsed) {
      res.status(502).json({ error: 'Vision model returned an unreadable response. Please try scanning again.' });
      return;
    }

    // Only consume a free scan (and daily caps) when actual food/ingredients were identified
    let scansUsed = actorScansUsed;
    let nextIpCount = ipScansUsed;
    let nextGlobalCount = globalScansUsed;
    if (parsed.isFood !== false) {
      if (actor) {
        const updated = await prisma.user.update({
          where: { id: actor.id },
          data: { scansUsed: { increment: 1 } },
          select: { scansUsed: true },
        });
        scansUsed = updated.scansUsed;
      }
      const [incIp, incGlobal] = await Promise.all([
        incrementIpDailyQuota(ipHash),
        incrementGlobalDailyQuota(),
      ]);
      nextIpCount = incIp;
      nextGlobalCount = incGlobal;
    }

    res.json({
      success: true,
      result: parsed,
      scansUsed,
      scansRemaining: actor?.isPro ? 999 : Math.max(0, limit - scansUsed),
      ipScansUsed: nextIpCount,
      globalScansUsed: nextGlobalCount,
    });
  } catch (error) {
    console.error('[API] /api/mama/scan error:', error);
    res.status(500).json({ error: 'Failed to scan food image. Please check AI credits or connection and try again.' });
  }
});
