import express, { Request, Response } from 'express';
import { Readable } from 'node:stream';
import cors from 'cors';
import dotenv from 'dotenv';
import { AI_CONFIG } from './config/aiConfig.js';
import { apiRouter } from './routes/api.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { paddleInternalRouter } from './routes/paddle.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { mamaRouter } from './routes/mama.routes.js';
import { requireAuthOrGuest } from './middleware/auth.middleware.js';
import { rateLimiter } from './middleware/rateLimiter.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Trust only the single reverse proxy hop (e.g. Render/Fly) so req.ip cannot be spoofed via leftmost X-Forwarded-For
app.set('trust proxy', 1);

// ─── Security Headers ──────────────────────────────────────────────────────────
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  next();
});

// ─── CORS ─────────────────────────────────────────────────────────────────────
const extraOrigins = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:8081',
  'http://localhost:19006',
  'exp://localhost:8081',
  ...extraOrigins,
];

app.use(cors((req, cb) => {
  const origin = req.header('Origin');
  // Allow public web Account Deletion portal from any static host (Google Play Data Safety requirement)
  if (req.path === '/api/auth/delete-account-web') {
    cb(null, {
      origin: true,
      methods: ['POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    });
    return;
  }
  // Allow native app (no origin) + allowed list
  if (!origin || allowedOrigins.includes(origin)) {
    cb(null, {
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Mama-Guest-Id',
        'X-Mama-Country',
        'X-Mama-Client-Ip',
        'X-Mama-Proxy-Secret',
        'X-Mama-Admin-Key',
      ],
      credentials: true,
    });
    return;
  }
  cb(new Error('CORS: origin not allowed'));
}));

// ─── Body Parser (supports compressed base64 vision scan frames) ─────────────
app.use(express.json({ limit: '4mb' }));

// ─── Global rate limiter ──────────────────────────────────────────────────────
app.use(rateLimiter);

// ─── Auth Routes (public) ─────────────────────────────────────────────────────
app.use('/api/auth', authRouter);

// ─── Admin Founder Analytics Routes (protected by MAMA_ADMIN_KEY / MAMA_ADMIN_EMAIL) ─
app.use('/api/admin', adminRouter);

// ─── Internal Paddle Billing Webhook Sync (authenticated via X-Mama-Admin-Key) ─
app.use('/api/internal/paddle', paddleInternalRouter);

// ─── Public Privacy-Safe Funnel Event Endpoint (no cookies, no IPs, no PII) ───
const ALLOWED_FUNNEL_EVENTS = new Set([
  'visit',
  'return_visit',
  'scan_started',
  'pantry_saved',
  'budget_started',
  'meal_ate',
  'meal_saved',
  'mama_chat',
  'paywall_viewed',
  'paywall_cta_clicked',
  'signup',
]);

app.post('/api/events', async (req: Request, res: Response) => {
  try {
    const event = typeof req.body?.event === 'string' ? req.body.event.trim() : '';
    if (!ALLOWED_FUNNEL_EVENTS.has(event)) {
      res.status(400).json({ error: 'Invalid event name' });
      return;
    }
    const rawSource = typeof req.body?.source === 'string' ? req.body.source.trim() : '/';
    const source = /^\/[a-zA-Z0-9/_-]{0,79}$/.test(rawSource) ? rawSource : '/';
    const itemCount =
      typeof req.body?.itemCount === 'number' && Number.isFinite(req.body.itemCount)
        ? Math.max(0, Math.min(200, Math.round(req.body.itemCount)))
        : null;
    const rawCountry =
      typeof req.body?.country === 'string' ? req.body.country.trim().toUpperCase() : '';
    const country = /^[A-Z]{2}$/.test(rawCountry) && rawCountry !== 'XX' ? rawCountry : null;
    const rawCity = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const city =
      rawCity && /^[\p{L}\p{N}\s.'-]{2,48}$/u.test(rawCity) ? rawCity.slice(0, 48) : null;
    const dateKey = new Date().toISOString().slice(0, 10);

    if (process.env.DATABASE_URL) {
      const { prisma } = await import('./db/prisma.js');
      const { ensureKitchenPersistenceSchema } = await import('./db/kitchenSchema.js');
      await ensureKitchenPersistenceSchema();
      const id = `fe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "FunnelEvent" ("id", "event", "source", "dateKey", "itemCount", "country", "city", "createdAt") VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP);`,
        id,
        event,
        source,
        dateKey,
        itemCount,
        country,
        city
      );
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('[API] POST /api/events error:', err);
    res.status(500).json({ error: 'Failed to record event' });
  }
});

// ─── Living Mama Unified Turn Endpoint ────────────────────────────────────────
app.use('/api/mama', mamaRouter);

// ─── Public AI Routes (no auth needed — no user-specific data) ───────────────
// Health check, AI generation, and pantry analysis work without a token
import { GroqService } from './services/groq.service.js';
import { ImageService } from './services/image.service.js';
import { VideoService } from './services/video.service.js';

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    groqConfigured: !!process.env.GROQ_API_KEY,
    openRouterConfigured: !!(process.env.OPENROUTER_API_KEY || process.env.EXPO_PUBLIC_OPENROUTER_API_KEY),
    dbConfigured: !!process.env.DATABASE_URL,
    visionModel: AI_CONFIG.visionPrimaryModel,
    chatModel: AI_CONFIG.textPrimaryModel,
    videoProviderMode: AI_CONFIG.videoProviderMode,
  });
});

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  try {
    const { messages, jsonMode, temperature, maxTokens, tier } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'messages array is required' });
      return;
    }
    const result = await GroqService.proxyChatCompletion({
      messages,
      jsonMode: Boolean(jsonMode),
      temperature: typeof temperature === 'number' ? temperature : 0.65,
      maxTokens: typeof maxTokens === 'number' ? Math.min(maxTokens, 3000) : 450,
      tier: tier === 'fast' || tier === 'quality' ? tier : undefined,
    });
    res.json(result);
  } catch (error) {
    console.error('[API public] /api/ai/chat error:', error);
    res.status(500).json({ error: 'Failed to complete AI chat' });
  }
});

app.post('/api/roll', async (req: Request, res: Response) => {
  try {
    const { timeOfDay, pantryItems, passedTitles, recentCookedTitles, kitchenPass } = req.body;
    const rolled = await GroqService.rollMeal({
      timeOfDay,
      pantryItems: Array.isArray(pantryItems) ? pantryItems : [],
      passedTitles: Array.isArray(passedTitles) ? passedTitles : [],
      recentCookedTitles: Array.isArray(recentCookedTitles) ? recentCookedTitles : [],
      kitchenPass,
    });
    res.json(rolled);
  } catch (error) {
    console.error('[API public] /api/roll error:', error);
    res.status(500).json({ error: 'Failed to roll meal' });
  }
});

app.post('/api/daily-edit', async (req: Request, res: Response) => {
  try {
    const pantryItems = (req.body?.pantryItems as string[]) || ['Eggs', 'Tomatoes', 'Rice', 'Onions'];
    const kitchenPass = req.body?.kitchenPass;
    const dailyEdit = await GroqService.generateDailyEdit(pantryItems, kitchenPass);
    res.json(dailyEdit);
  } catch (error) {
    console.error('[API public] /daily-edit error:', error);
    res.status(500).json({ error: 'Failed to generate daily edit' });
  }
});

app.post('/api/kitchen/analyze', async (req: Request, res: Response) => {
  try {
    const items = (req.body?.items as string[]) || [];
    if (!items.length) { res.status(400).json({ error: 'Provide items array.' }); return; }
    const analysis = await GroqService.analyzePantry(items);
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: 'Failed to analyze pantry' });
  }
});

app.post('/api/recipes/generate', async (req: Request, res: Response) => {
  try {
    const ingredients = (req.body?.availableIngredients as string[]) || ['Eggs', 'Tomatoes', 'Rice'];
    const title = req.body?.titleSuggestion as string | undefined;
    const recipe = await GroqService.generateRecipe(ingredients, title);
    res.json(recipe);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate recipe' });
  }
});

app.post('/api/images/generate', async (req: Request, res: Response) => {
  try {
    const { prompt, mealType } = req.body;
    if (!prompt) { res.status(400).json({ error: 'Prompt is required' }); return; }
    const result = await ImageService.generateFoodImage(prompt, mealType);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate image' });
  }
});

app.all(['/api/videos/search', '/api/video/search'], async (req: Request, res: Response) => {
  try {
    const dish = (req.body?.dish || req.query.dish || req.body?.prompt || req.query.prompt || '') as string;
    const ingredients = (req.body?.ingredients as string[]) || undefined;
    const forceRefresh = Boolean(req.body?.forceRefresh || req.query.forceRefresh === 'true');
    const goal = (req.body?.goal || req.query.goal) as string | undefined;
    const mode = (req.body?.mode || req.query.mode) as string | undefined;
    const rawExclude = req.body?.excludeIds ?? req.query.excludeIds;
    const excludeIds = Array.isArray(rawExclude)
      ? rawExclude.map((x) => String(x)).slice(0, 80)
      : typeof rawExclude === 'string' && rawExclude.trim()
      ? rawExclude.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 80)
      : undefined;

    if (!dish && (!ingredients || ingredients.length === 0)) {
      res.status(400).json({ error: 'dish name or ingredients required' });
      return;
    }

    const result = await VideoService.searchCookingVideo(dish, ingredients, forceRefresh, {
      goal,
      mode,
      excludeIds,
      cacheOnly: Boolean(req.body?.cacheOnly || req.query.cacheOnly === 'true'),
    });
    res.json({
      success: !!result,
      video: result,
      alternates: result?.alternates || [],
      ...(result ? {} : { reason: VideoService.getLastFailureReason() || 'unavailable' }),
    });
  } catch (error) {
    console.error('[API public] /api/videos/search error:', error);
    res.status(500).json({ error: 'Failed to search video' });
  }
});

const ALLOWED_VIDEO_HOST_SUFFIXES = [
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.tiktokcdn-in.com',
  '.tiktokcdn-ap.com',
  '.tiktokcdn-row.com',
  '.tiktokv.com',
  '.ibytedtos.com',
  '.byteoversea.com',
  '.byteicdn.com',
  '.bytecdn.cn',
  '.muscdn.com',
  '.akamaized.net',
  '.tikwm.com',
];

function isAllowedVideoProxyUrl(raw: string): URL | null {
  try {
    const normalized = raw.startsWith('http://')
      ? `https://${raw.slice('http://'.length)}`
      : raw;
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_VIDEO_HOST_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1)
    );
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Byte-range streaming proxy for TikTok CDN videos.
 * Works around ISP/regional throttling of v19.tiktokcdn.com and injects required Referer/User-Agent headers.
 */
app.get('/api/videos/stream', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const targetUrl = isAllowedVideoProxyUrl(rawUrl);
  if (!targetUrl) {
    res.status(400).json({ error: 'Invalid or unsupported video URL' });
    return;
  }

  const controller = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const upstreamHeaders: Record<string, string> = {
      Referer: 'https://www.tiktok.com/',
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    };
    const range = req.header('range');
    if (range) {
      upstreamHeaders.Range = range;
    }

    const upstream = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: upstreamHeaders,
      signal: controller.signal,
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).end();
      return;
    }

    res.status(upstream.status);
    const passHeaders = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'cache-control',
    ];
    for (const h of passHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    if (!upstream.headers.get('accept-ranges')) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
    if (!upstream.headers.get('content-type')) {
      res.setHeader('Content-Type', 'video/mp4');
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (err?.name === 'AbortError') return;
    if (!res.headersSent) {
      res.status(502).json({ error: 'Video stream proxy failed' });
    } else {
      res.end();
    }
  }
});

app.post('/api/discover', async (req: Request, res: Response) => {
  try {
    const pantryItems = (req.body?.pantryItems as string[]) || ['Eggs', 'Tomatoes', 'Rice', 'Onions'];
    const kitchenPass = req.body?.kitchenPass;
    const deck = await GroqService.generateDiscoverDeck(pantryItems, kitchenPass);
    res.json({ meals: deck.meals });
  } catch (error) {
    console.error('[API public] /discover error:', error);
    res.status(500).json({ error: 'Failed to generate discover deck' });
  }
});

app.all(['/api/meals/recommendations', '/api/recommendations'], async (req: Request, res: Response) => {
  try {
    const timeLimit = req.query.timeLimit ? parseInt(req.query.timeLimit as string) : 20;
    const gear = (req.query.gear as string) || 'one_pan';
    const cuisine = (req.query.cuisine as string) || 'african_caribbean';
    const deck = await GroqService.generateDiscoverDeck([], {
      timeLimitMinutes: timeLimit,
      cookingGear: gear,
      cuisineAnchor: cuisine,
    } as any);
    res.json(deck.meals);
  } catch (error) {
    console.error('[API public] /api/meals/recommendations error:', error);
    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

// ─── Persistent Kitchen API Routes (JWT account OR X-Mama-Guest-Id guest) ─────
app.use('/api', requireAuthOrGuest as express.RequestHandler, apiRouter);

// ─── Root Info ────────────────────────────────────────────────────────────────
app.get('/', (_req: Request, res: Response) => {
  res.json({
    app: 'Mama Dish API Backend',
    version: '1.0.0',
    documentation: {
      health: 'GET /api/health',
      dailyEdit: 'POST /api/daily-edit',
      analyzePantry: 'POST /api/kitchen/analyze',
      generateRecipe: 'POST /api/recipes/generate',
      generateImage: 'POST /api/images/generate',
      savedMeals: 'GET /api/saved-meals',
      decisions: 'POST /api/decisions',
    },
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.listen(PORT, () => {
  console.log(`✅ Mama Dish Backend running on http://localhost:${PORT}`);
  console.log(`🔒 Auth: JWT (30d expiry) + bcrypt + rate limiting`);
  console.log(`🤖 Groq AI: ${process.env.GROQ_API_KEY ? 'Connected' : '⚠️ Missing'}`);
  console.log(`🎨 Cloudflare FLUX: ${process.env.CLOUDFLARE_ACCOUNT_ID ? 'Connected' : '⚠️ Missing'}`);
  console.log(`🗄️  Database: ${process.env.DATABASE_URL ? 'Connected' : '⚠️ Missing'}`);
});
