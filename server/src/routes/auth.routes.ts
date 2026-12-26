import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../db/prisma.js';
import {
  ensureKitchenPersistenceSchema,
  isValidGuestId,
  mergeGuestIntoUser,
} from '../db/kitchenSchema.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { requireAuth, AuthRequest } from '../middleware/auth.middleware.js';
import { EmailService } from '../services/email.service.js';

export const authRouter = Router();

const JWT_SECRET = process.env.JWT_SECRET || 'mama-kitchen-secret-change-in-prod';
const JWT_EXPIRES = '30d';

// Short-lived in-memory password reset codes (hashed, 15-min TTL, max 5 verification attempts)
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;
const passwordResetStore = new Map<
  string,
  { codeHash: string; expiresAt: number; attempts: number }
>();

function hashResetCode(email: string, code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${email}:${code}:${JWT_SECRET}`)
    .digest('hex');
}

function makeToken(userId: string) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

function sanitizeEmail(email: string) {
  return email.toLowerCase().trim();
}

/**
 * POST /api/auth/signup
 * Body: { name, email, password, guestId? }
 * If an unclaimed guest User matches `guestId` (or `x-mama-guest-id`), upgrades it in-place
 * so 100% of guest pantry, calendar, saved meals, decisions, memories, and scan count persist.
 */
authRouter.post('/signup', authRateLimiter, async (req: Request, res: Response) => {
  try {
    await ensureKitchenPersistenceSchema();
    const { name, email, password, guestId: bodyGuestId } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      guestId?: string;
    };
    const rawGuestId = bodyGuestId || req.header('x-mama-guest-id');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const cleanEmail = sanitizeEmail(email);
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const cleanName = name?.trim() || "Mama's Child";

    let user = null;
    let guestMigrated = false;

    if (isValidGuestId(rawGuestId)) {
      const unclaimedGuest = await prisma.user.findUnique({
        where: { guestId: rawGuestId.trim() },
      });
      if (unclaimedGuest && unclaimedGuest.email === null) {
        user = await prisma.user.update({
          where: { id: unclaimedGuest.id },
          data: {
            email: cleanEmail,
            name: cleanName,
            passwordHash,
            guestId: null,
          },
        });
        guestMigrated = true;
      }
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: cleanEmail,
          name: cleanName,
          passwordHash,
        },
      });
    }

    const token = makeToken(user.id);

    // Send welcome email via Resend (fire-and-forget)
    EmailService.sendWelcomeEmail(cleanEmail, user.name).catch((emailErr) => {
      console.warn('[AUTH] Welcome email send error (non-fatal):', emailErr);
    });

    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
      guestMigrated,
    });
  } catch (err) {
    console.error('[AUTH] /signup error:', err);
    res.status(500).json({ error: 'Sign up failed. Please try again.' });
  }
});

/**
 * POST /api/auth/signin
 * Body: { email, password, guestId? }
 * If an unclaimed guest User matches `guestId` (or `x-mama-guest-id`), merges guest data into the account.
 */
authRouter.post('/signin', authRateLimiter, async (req: Request, res: Response) => {
  try {
    await ensureKitchenPersistenceSchema();
    const { email, password, guestId: bodyGuestId } = req.body as {
      email?: string;
      password?: string;
      guestId?: string;
    };
    const rawGuestId = bodyGuestId || req.header('x-mama-guest-id');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const cleanEmail = sanitizeEmail(email);
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    // Constant-time compare to prevent timing attacks
    const dummyHash = '$2a$12$invalidhashfortimingprotection00000000000000000000000000';
    const hashToCheck = user?.passwordHash || dummyHash;
    const valid = await bcrypt.compare(password, hashToCheck);

    if (!user || !user.passwordHash || !valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    let guestMigrated = false;
    if (isValidGuestId(rawGuestId)) {
      const mergeRes = await mergeGuestIntoUser(rawGuestId.trim(), user.id);
      guestMigrated = mergeRes.merged;
    }

    const token = makeToken(user.id);
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
      guestMigrated,
    });
  } catch (err) {
    console.error('[AUTH] /signin error:', err);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

/**
 * POST /api/auth/forgot-password
 * Generates a 6-digit recovery code (15-min TTL), stores its salted SHA-256 hash,
 * and emails it via Resend without leaking whether the email is registered.
 */
authRouter.post('/forgot-password', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { email } = req.body as { email?: string };
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      const cleanEmail = sanitizeEmail(email);
      const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (user) {
        // Generate cryptographically secure 6-digit verification code
        const resetCode = crypto.randomInt(100000, 1000000).toString();
        passwordResetStore.set(cleanEmail, {
          codeHash: hashResetCode(cleanEmail, resetCode),
          expiresAt: Date.now() + RESET_CODE_TTL_MS,
          attempts: 0,
        });
        EmailService.sendPasswordResetEmail(cleanEmail, resetCode).catch((err) => {
          console.warn('[AUTH] Forgot-password email error:', err);
        });
      }
    }
  } catch (err) {
    console.warn('[AUTH] /forgot-password handled error:', err);
  }
  res.json({ message: 'If that email exists, a 6-digit reset code has been sent.' });
});

/**
 * POST /api/auth/reset-password
 * Body: { email, code, newPassword }
 * Verifies the 6-digit recovery code and updates the user's bcrypt password hash.
 */
authRouter.post('/reset-password', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { email, code, newPassword } = (req.body || {}) as {
      email?: string;
      code?: string;
      newPassword?: string;
    };

    if (!email || !code || !newPassword) {
      res.status(400).json({ error: 'Email, 6-digit code, and new password are required.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const cleanEmail = sanitizeEmail(email);
    const cleanCode = code.trim();
    const record = passwordResetStore.get(cleanEmail);

    if (!record || Date.now() > record.expiresAt) {
      passwordResetStore.delete(cleanEmail);
      res.status(400).json({ error: 'Reset code expired or not found. Please request a new code.' });
      return;
    }

    if (record.attempts >= RESET_MAX_ATTEMPTS) {
      passwordResetStore.delete(cleanEmail);
      res.status(429).json({ error: 'Too many invalid attempts. Please request a new reset code.' });
      return;
    }

    const candidateHash = hashResetCode(cleanEmail, cleanCode);
    const matches =
      candidateHash.length === record.codeHash.length &&
      crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(record.codeHash));

    if (!matches) {
      record.attempts += 1;
      res.status(400).json({ error: 'Invalid verification code. Please check your email and try again.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      passwordResetStore.delete(cleanEmail);
      res.status(400).json({ error: 'Account not found.' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });
    passwordResetStore.delete(cleanEmail);

    res.json({ success: true, message: 'Password updated! You can now sign in with your new password.' });
  } catch (err) {
    console.error('[AUTH] /reset-password error:', err);
    res.status(500).json({ error: 'Could not update password. Please try again.' });
  }
});

/**
 * DELETE /api/auth/account
 * Deletes current authenticated user and cascades to all related records
 */
authRouter.delete('/account', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await prisma.user.delete({
      where: { id: userId },
    });
    res.json({ success: true, message: 'Account and associated data deleted permanently.' });
  } catch (err) {
    console.error('[AUTH] /account DELETE error:', err);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

/**
 * POST /api/auth/delete-account-web
 * Public web portal endpoint required by Google Play Data Safety so users can
 * permanently delete their account and cascaded data without reinstalling the app.
 */
authRouter.post('/delete-account-web', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required to verify account ownership.' });
      return;
    }

    const cleanEmail = sanitizeEmail(email);
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    const dummyHash = '$2a$12$invalidhashfortimingprotection00000000000000000000000000';
    const hashToCheck = user?.passwordHash || dummyHash;
    const valid = await bcrypt.compare(password, hashToCheck);

    if (!user || !user.passwordHash || !valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await prisma.user.delete({
      where: { id: user.id },
    });

    res.json({
      success: true,
      message: 'Your Mama Dish account and all associated data have been permanently deleted.',
    });
  } catch (err) {
    console.error('[AUTH] /delete-account-web error:', err);
    res.status(500).json({ error: 'Failed to process account deletion. Please try again.' });
  }
});
