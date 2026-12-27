import { NextRequest, NextResponse } from 'next/server';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  deleteActorItemPrice,
  loadActorKitchenState,
  upsertActorItemPrice,
} from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  const state = await loadActorKitchenState(ctx);
  const res = NextResponse.json({
    success: true,
    prices: state.itemPrices || [],
    storageSource: state.storageSource,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}

export async function PUT(req: NextRequest) {
  const ctx = await getActorContext();
  const attachGuest = (res: NextResponse) => {
    if (ctx.mintedGuest) {
      res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    }
    return res;
  };

  try {
    const body = (await req.json().catch(() => null)) as {
      itemKey?: unknown;
      itemName?: unknown;
      unit?: unknown;
      country?: unknown;
      currencyCode?: unknown;
      unitPrice?: unknown;
    } | null;

    const itemKey = typeof body?.itemKey === 'string' ? body.itemKey.trim().toLowerCase() : '';
    const itemName =
      typeof body?.itemName === 'string' && body.itemName.trim()
        ? body.itemName.trim().slice(0, 80)
        : itemKey;
    const unit =
      typeof body?.unit === 'string' && body.unit.trim()
        ? body.unit.trim().toLowerCase().slice(0, 24)
        : 'portion';
    const country =
      typeof body?.country === 'string' ? body.country.trim().toUpperCase().slice(0, 4) : '';
    const currencyCode =
      typeof body?.currencyCode === 'string'
        ? body.currencyCode.trim().toUpperCase().slice(0, 8)
        : '';
    const unitPrice = Number(body?.unitPrice);

    if (
      !itemKey ||
      !country ||
      !currencyCode ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      return attachGuest(
        NextResponse.json(
          { error: 'Enter a positive price greater than zero.' },
          { status: 400 }
        )
      );
    }

    const saved = await upsertActorItemPrice(ctx, {
      itemKey,
      itemName,
      unit,
      country,
      currencyCode,
      unitPrice,
    });

    return attachGuest(
      NextResponse.json({
        success: true,
        synced: true,
        prices: saved.prices,
        storageSource: saved.storageSource,
      })
    );
  } catch {
    return attachGuest(
      NextResponse.json(
        { error: 'Could not save your item price. Check your connection and try again.' },
        { status: 500 }
      )
    );
  }
}

export async function DELETE(req: NextRequest) {
  const ctx = await getActorContext();
  const attachGuest = (res: NextResponse) => {
    if (ctx.mintedGuest) {
      res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    }
    return res;
  };

  try {
    const body = (await req.json().catch(() => ({}))) as {
      itemKey?: string;
      unit?: string;
      country?: string;
      currencyCode?: string;
    };
    const itemKey = typeof body.itemKey === 'string' ? body.itemKey.trim().toLowerCase() : '';
    const country = typeof body.country === 'string' ? body.country.trim().toUpperCase() : '';
    if (!itemKey || !country) {
      return attachGuest(
        NextResponse.json(
          { error: 'itemKey and country are required to reset a price.' },
          { status: 400 }
        )
      );
    }

    const updated = await deleteActorItemPrice(ctx, {
      itemKey,
      unit: body.unit,
      country,
      currencyCode: body.currencyCode,
    });
    return attachGuest(
      NextResponse.json({
        success: true,
        synced: true,
        prices: updated.prices,
      })
    );
  } catch {
    return attachGuest(
      NextResponse.json(
        { error: 'Could not reset that item price right now.' },
        { status: 500 }
      )
    );
  }
}
