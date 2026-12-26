import { Router, Request, Response } from 'express';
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
      if (user) return user;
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
    if (actor && !actor.isPro && (actor.scansUsed || 0) >= limit) {
      res.status(429).json({
        error: `You have used your ${limit} free scans. Create an account or upgrade to scan more, or edit your pantry manually.`,
        code: 'SCAN_LIMIT_REACHED',
        limitReached: true,
        scansUsed: actor.scansUsed,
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

    // Only consume a free scan when actual food/ingredients were identified
    let scansUsed = actor?.scansUsed ?? 0;
    if (actor && parsed.isFood !== false) {
      const updated = await prisma.user.update({
        where: { id: actor.id },
        data: { scansUsed: { increment: 1 } },
        select: { scansUsed: true },
      });
      scansUsed = updated.scansUsed;
    }

    res.json({
      success: true,
      result: parsed,
      ...(actor
        ? {
            scansUsed,
            scansRemaining: actor.isPro ? 999 : Math.max(0, limit - scansUsed),
          }
        : {}),
    });
  } catch (error) {
    console.error('[API] /api/mama/scan error:', error);
    res.status(500).json({ error: 'Failed to scan food image. Please check AI credits or connection and try again.' });
  }
});
