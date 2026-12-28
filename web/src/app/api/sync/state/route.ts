import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  loadActorKitchenState,
  patchActorKitchenState,
  type KitchenStatePatchInput,
} from '@/lib/server/kitchenStateStore';
import {
  evaluateScanQuota,
  extractClientIp,
  getGlobalDailyScansUsed,
  getIpDailyScansUsed,
  hashClientIp,
} from '@/lib/server/scanGuard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = await getActorContext();
  const ipHash = await hashClientIp(extractClientIp(req));
  const state = await loadActorKitchenState(ctx);
  const quota = evaluateScanQuota({
    isPro: Boolean(state.actor.isPro),
    actorScansUsed: state.actor.scansUsed || 0,
    ipScansUsed: getIpDailyScansUsed(ipHash),
    globalScansUsed: getGlobalDailyScansUsed(),
    freeGuestLimit: WEB_AI_CONFIG.freeGuestScanLimit,
    dailyIpCap: WEB_AI_CONFIG.dailyIpScanCap,
    dailyGlobalCap: WEB_AI_CONFIG.dailyGlobalScanCap,
  });

  const res = NextResponse.json({
    success: true,
    ...state,
    actor: {
      ...state.actor,
      scansUsed: quota.actorScansUsed,
    },
    scanQuota: {
      scansUsed: quota.actorScansUsed,
      scansRemaining: quota.scansRemaining,
      limit: WEB_AI_CONFIG.freeGuestScanLimit,
      limitReached: quota.limitReached,
      ipCapReached: quota.ipCapReached,
      dailyCapReached: quota.globalCapReached,
      dailyIpCap: WEB_AI_CONFIG.dailyIpScanCap,
      dailyGlobalCap: WEB_AI_CONFIG.dailyGlobalScanCap,
      isPro: Boolean(state.actor.isPro),
    },
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}

export async function PATCH(req: NextRequest) {
  const ctx = await getActorContext();
  const raw = (await req.json().catch(() => ({}))) as KitchenStatePatchInput;

  const currentState = await loadActorKitchenState(ctx).catch(() => null);
  const isActorPro = Boolean(currentState?.actor?.isPro);

  // Security: strip client-controlled quota/Pro fields and clamp non-Pro bodyGoal to 'balanced'
  const sanitizedPatch: KitchenStatePatchInput = {
    ...raw,
    bodyGoal:
      typeof raw?.bodyGoal === 'string'
        ? isActorPro
          ? raw.bodyGoal
          : 'balanced'
        : undefined,
    scansUsed: undefined,
    incrementScans: undefined,
    preferences: raw?.preferences
      ? {
          ...raw.preferences,
          isPro: undefined,
        }
      : undefined,
  };

  const state = await patchActorKitchenState(ctx, sanitizedPatch);
  const res = NextResponse.json({
    success: true,
    synced: true,
    ...state,
    actor: {
      ...state.actor,
      scansUsed: state.actor.scansUsed || 0,
    },
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}
