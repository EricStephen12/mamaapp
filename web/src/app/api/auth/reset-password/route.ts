import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      email?: string;
      code?: string;
      newPassword?: string;
    };
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!email || !code || !newPassword) {
      return NextResponse.json(
        { error: 'Email, 6-digit code, and new password are required.' },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const upstream = await fetch(`${BACKEND_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, newPassword }),
      cache: 'no-store',
    });

    const json = (await upstream.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      error?: string;
    };

    if (!upstream.ok) {
      return NextResponse.json(
        { error: json.error || 'Could not reset password. Please try again.' },
        { status: upstream.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: json.message || 'Password updated! You can now sign in.',
    });
  } catch {
    return NextResponse.json({ error: 'Could not reset password right now.' }, { status: 500 });
  }
}
