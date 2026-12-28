import { NextRequest, NextResponse } from 'next/server';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  loadActorKitchenState,
  replaceActorPantry,
} from '@/lib/server/kitchenStateStore';
import type { PantryItemRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const ctx = await getActorContext();
    const state = await loadActorKitchenState(ctx);
    const res = NextResponse.json({
      success: true,
      items: state.pantry,
      scansUsed: state.actor.scansUsed,
      isPro: state.actor.isPro,
      storageSource: state.storageSource,
    });
    if (ctx.mintedGuest) {
      res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Could not load your saved pantry. Please refresh and try again.' },
      { status: 500 }
    );
  }
}

async function handleSavePantry(req: NextRequest) {
  const ctx = await getActorContext();
  const attachGuestCookie = (res: NextResponse) => {
    if (ctx.mintedGuest) {
      res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    }
    return res;
  };

  try {
    const body = (await req.json().catch(() => null)) as { items?: unknown } | null;
    if (!body || !Array.isArray(body.items)) {
      return attachGuestCookie(
        NextResponse.json(
          { error: 'Invalid pantry payload — expected a list of ingredients.' },
          { status: 400 }
        )
      );
    }

    if (body.items.length > 80) {
      return attachGuestCookie(
        NextResponse.json(
          { error: 'Pantry list is too long (maximum 80 items).' },
          { status: 400 }
        )
      );
    }

    const sanitized: PantryItemRecord[] = [];
    const seen = new Set<string>();
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object') continue;
      const obj = raw as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const quantity =
        typeof obj.quantity === 'string' && obj.quantity.trim()
          ? obj.quantity.trim().slice(0, 48)
          : null;
      const unit =
        typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim().slice(0, 24) : null;
      const category =
        typeof obj.category === 'string' && obj.category.trim()
          ? obj.category.trim().slice(0, 32)
          : 'pantryStaples';
      const spoilDays =
        typeof obj.spoilDays === 'number' && Number.isFinite(obj.spoilDays)
          ? Math.max(1, Math.min(365, Math.round(obj.spoilDays)))
          : null;

      sanitized.push({
        id: typeof obj.id === 'string' ? obj.id : undefined,
        name,
        quantity,
        unit,
        category,
        spoilDays,
      });
    }

    const saved = await replaceActorPantry(ctx, sanitized);
    const res = NextResponse.json({
      success: true,
      synced: true,
      items: saved.items,
      storageSource: saved.storageSource,
    });
    // Lightweight boolean cookie (no pantry contents) so `/` routes returning users straight to their feed server-side
    if (saved.items.length > 0) {
      res.cookies.set('mama_has_pantry', '1', {
        httpOnly: false,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 180,
      });
    } else {
      res.cookies.delete('mama_has_pantry');
    }
    return attachGuestCookie(res);
  } catch {
    return attachGuestCookie(
      NextResponse.json(
        { error: 'Could not save your pantry right now. Check your connection and try again.' },
        { status: 500 }
      )
    );
  }
}

export async function PUT(req: NextRequest) {
  return handleSavePantry(req);
}

export async function POST(req: NextRequest) {
  return handleSavePantry(req);
}
