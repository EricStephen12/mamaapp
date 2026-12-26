import { NextRequest, NextResponse } from 'next/server';

const GUEST_COOKIE = 'mama_guest_id';
const GUEST_ID_REGEX = /^guest_[a-z0-9_-]{12,64}$/i;

function mintGuestId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `guest_${hex}`;
}

export function middleware(req: NextRequest) {
  const existing = req.cookies.get(GUEST_COOKIE)?.value;
  const hasValidGuest = Boolean(existing && GUEST_ID_REGEX.test(existing));
  const guestId = hasValidGuest ? existing! : mintGuestId();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-mama-guest-id', guestId);

  const res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (!hasValidGuest) {
    res.cookies.set(GUEST_COOKIE, guestId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365, // 1 year persistent guest identity
    });
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.svg|manifest\\.webmanifest|assets/|robots\\.txt|sitemap\\.xml).*)',
  ],
};
