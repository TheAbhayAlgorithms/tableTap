import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { SessionStartInputSchema } from '@tabletap/core';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/auth/rate-limit';

export const CUSTOMER_SESSION_COOKIE = 'tt_customer_session';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function signSessionId(sessionId: string): string {
  const secret = process.env.SESSION_HMAC_SECRET ?? 'dev-only-session-hmac-secret-change-in-production';
  const sig = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const parsed = SessionStartInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid tableSlug or token' }, { status: 400 });
    }

    const limit = checkRateLimit(`session-start:${parsed.data.tableSlug}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const admin = createSupabaseAdminClient();
    const tokenHash = sha256(parsed.data.token);

    const { data: table, error: tblErr } = await admin
      .from('tables')
      .select('id, cafe_id, label, slug, active, qr_secret_hash')
      .eq('slug', parsed.data.tableSlug)
      .eq('active', true)
      .single();

    if (tblErr || !table || table.qr_secret_hash !== tokenHash) {
      return NextResponse.json({ error: 'Invalid or expired table QR code' }, { status: 401 });
    }

    const { data: session, error: sessErr } = await admin
      .from('table_sessions')
      .insert({
        cafe_id: table.cafe_id,
        table_id: table.id,
      })
      .select('id, cafe_id, table_id, started_at')
      .single();

    if (sessErr || !session) {
      return NextResponse.json({ error: 'Failed to create anonymous session' }, { status: 500 });
    }

    const signed = signSessionId(session.id as string);
    const res = NextResponse.json({
      ok: true,
      sessionId: session.id,
      table: { id: table.id, label: table.label, slug: table.slug },
    });
    res.cookies.set(CUSTOMER_SESSION_COOKIE, signed, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 3,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Session start failed' }, { status: 500 });
  }
}
