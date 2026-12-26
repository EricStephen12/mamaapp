import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db/prisma.js';
import {
  ensureKitchenPersistenceSchema,
  findOrCreateGuestUser,
  isValidGuestId,
} from '../db/kitchenSchema.js';

const JWT_SECRET = process.env.JWT_SECRET || 'mama-kitchen-secret-change-in-prod';

export interface AuthRequest extends Request {
  userId?: string;
  guestId?: string;
  isGuest?: boolean;
}

/**
 * Strict JWT auth middleware — required for account-level security actions (e.g. account deletion).
 */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.path === '/health' || req.path === '/api/health') {
    return next();
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
    const exists = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true },
    });
    if (!exists) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    req.userId = payload.sub;
    req.isGuest = false;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

/**
 * Unified User-or-Guest middleware for persistent kitchen routes.
 * - Valid `Authorization: Bearer <jwt>` -> resolves authenticated User (`req.isGuest = false`).
 * - Otherwise valid `X-Mama-Guest-Id: guest_...` -> finds or creates persistent guest User (`req.isGuest = true`).
 */
export async function requireAuthOrGuest(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.path === '/health' || req.path === '/api/health') {
    return next();
  }

  const rawGuestHeader = req.header('x-mama-guest-id');
  if (isValidGuestId(rawGuestHeader)) {
    req.guestId = rawGuestHeader.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      await ensureKitchenPersistenceSchema();
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      const exists = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true },
      });
      if (exists) {
        req.userId = payload.sub;
        req.isGuest = false;
        next();
        return;
      }
      if (!req.guestId) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }
    } catch {
      if (!req.guestId) {
        res.status(401).json({ error: 'Invalid or expired token.' });
        return;
      }
    }
  }

  if (req.guestId) {
    try {
      const countryHint = req.header('x-mama-country') || undefined;
      const guestUser = await findOrCreateGuestUser(req.guestId, countryHint);
      req.userId = guestUser.id;
      req.isGuest = true;
      next();
      return;
    } catch (err) {
      console.error('[AuthMiddleware] Failed to initialize guest session:', err);
      res.status(500).json({ error: 'Failed to initialize guest session.' });
      return;
    }
  }

  res.status(401).json({ error: 'Authentication or guest session required.' });
}
