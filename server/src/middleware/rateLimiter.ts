import { Request, Response, NextFunction } from 'express';

const WINDOW_MS = 60_000; // 1 minute
const MAX_GLOBAL_REQUESTS = 180;
const MAX_VIDEO_SEARCH_REQUESTS = 30;
const MAX_AI_REQUESTS = 18;
const MAX_AUTH_REQUESTS = 10;

interface CounterEntry {
  count: number;
  resetAt: number;
}

const globalMap = new Map<string, CounterEntry>();
const videoSearchMap = new Map<string, CounterEntry>();
const aiMap = new Map<string, CounterEntry>();
const authMap = new Map<string, CounterEntry>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function hitBucket(map: Map<string, CounterEntry>, key: string, limit: number): boolean {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now > entry.resetAt) {
    map.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

// Periodically prune stale buckets so memory stays flat over long uptimes
setInterval(() => {
  const now = Date.now();
  for (const map of [globalMap, videoSearchMap, aiMap, authMap]) {
    for (const [k, v] of map.entries()) {
      if (now > v.resetAt) map.delete(k);
    }
  }
}, 5 * 60_000).unref();

/**
 * Tiered in-memory rate limiter protecting expensive AI & RapidAPI endpoints from web abuse
 * while keeping byte-range video streaming smooth.
 */
export function rateLimiter(req: Request, res: Response, next: NextFunction) {
  const path = req.path;

  // Health checks and allowlisted byte-range video streaming stay smooth for scrubbing
  if (path === '/api/health' || path === '/api/videos/stream' || path.startsWith('/api/images')) {
    next();
    return;
  }

  const ip = getClientIp(req);

  // Tight cap on AI / LLM / Vision routes to protect OpenRouter/Groq credits
  if (
    path.startsWith('/api/ai') ||
    path.startsWith('/api/mama') ||
    path === '/api/roll' ||
    path === '/api/daily-edit' ||
    path === '/api/discover' ||
    path.startsWith('/api/recipes')
  ) {
    if (!hitBucket(aiMap, ip, MAX_AI_REQUESTS)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
  }

  // Separate cap on RapidAPI video search (still generous for real browsing)
  if (path === '/api/videos/search' || path === '/api/video/search') {
    if (!hitBucket(videoSearchMap, ip, MAX_VIDEO_SEARCH_REQUESTS)) {
      res.status(429).json({ error: 'Too many video lookups. Please slow down.' });
      return;
    }
  }

  if (!hitBucket(globalMap, ip, MAX_GLOBAL_REQUESTS)) {
    res.status(429).json({ error: 'Too many requests. Please slow down.' });
    return;
  }

  next();
}

/**
 * Stricter limiter for auth endpoints — 10 per minute per IP.
 */
export function authRateLimiter(req: Request, res: Response, next: NextFunction) {
  if (!hitBucket(authMap, getClientIp(req), MAX_AUTH_REQUESTS)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
    return;
  }
  next();
}
