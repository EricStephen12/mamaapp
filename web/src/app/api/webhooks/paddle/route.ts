import { NextRequest, NextResponse } from 'next/server';
import { getRuntimeAdminKey } from '@/lib/server/adminAuth';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

const MAX_SIGNATURE_AGE_SECONDS = 300; // 5 minutes replay window

function getWebhookSecret(): string {
  return (process.env.PADDLE_WEBHOOK_SECRET || '').trim();
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies Paddle Billing v2 `Paddle-Signature: ts=...;h1=...` header using Web Crypto HMAC-SHA256.
 * Works identically on Cloudflare Workers and Node.js.
 */
async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;

  const parts = signatureHeader.split(';').reduce<Record<string, string[]>>((acc, chunk) => {
    const eq = chunk.indexOf('=');
    if (eq <= 0) return acc;
    const k = chunk.slice(0, eq).trim();
    const v = chunk.slice(eq + 1).trim();
    if (!acc[k]) acc[k] = [];
    acc[k].push(v);
    return acc;
  }, {});

  const ts = parts.ts?.[0];
  const h1List = parts.h1 || [];
  if (!ts || !/^\d+$/.test(ts) || h1List.length === 0) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (age > MAX_SIGNATURE_AGE_SECONDS) return false;

  const signedPayload = `${ts}:${rawBody}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(sigBuf), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');

  return h1List.some((candidate) => timingSafeEqualHex(computedHex, candidate.toLowerCase()));
}

export async function POST(req: NextRequest) {
  const secret = getWebhookSecret();
  if (!secret) {
    console.error('[PaddleWebhook] PADDLE_WEBHOOK_SECRET is not configured.');
    return NextResponse.json(
      { ok: false, error: 'Webhook secret not configured.' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const signature = req.headers.get('paddle-signature');
  const valid = await verifyPaddleSignature(rawBody, signature, secret);
  if (!valid) {
    return NextResponse.json({ ok: false, error: 'Invalid Paddle signature.' }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const eventType = typeof payload.event_type === 'string' ? payload.event_type : '';
  const eventId = typeof payload.event_id === 'string' ? payload.event_id : '';
  const data = (payload.data || {}) as Record<string, unknown>;

  const supported = new Set([
    'subscription.activated',
    'subscription.created',
    'subscription.resumed',
    'subscription.updated',
    'subscription.canceled',
    'subscription.paused',
    'subscription.past_due',
    'transaction.completed',
    'adjustment.created',
  ]);

  if (!supported.has(eventType)) {
    return NextResponse.json({ ok: true, ignored: true, eventType });
  }

  const adminKey = getRuntimeAdminKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/internal/paddle/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(adminKey.length >= 8 ? { 'X-Mama-Admin-Key': adminKey } : {}),
      },
      body: JSON.stringify({ eventId, eventType, data }),
      signal: controller.signal,
      cache: 'no-store',
    });

    const json = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    if (!upstream.ok) {
      console.error('[PaddleWebhook] Backend sync failed:', upstream.status, json);
      return NextResponse.json(
        { ok: false, error: 'Backend sync failed', detail: json },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, ...json });
  } catch (err) {
    console.error('[PaddleWebhook] Backend unreachable:', err);
    return NextResponse.json({ ok: false, error: 'Backend unreachable' }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
