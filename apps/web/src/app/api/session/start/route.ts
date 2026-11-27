import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { SessionStartInputSchema } from '@tabletap/core';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import {
  CUSTOMER_SESSION_COOKIE,
  getActiveCustomerSession,
  signCustomerSessionId,
} from '@/lib/auth/customer';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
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

    // Resume existing valid session for the same table if present
    const existing = await getActiveCustomerSession();
    if (existing && existing.tableId === table.id) {
      const signedExisting = signCustomerSessionId(existing.sessionId);
      const res = NextResponse.json({
        ok: true,
        resumed: true,
        sessionId: existing.sessionId,
        signedToken: signedExisting,
        table: { id: table.id, label: table.label, slug: table.slug },
      });
      res.cookies.set(CUSTOMER_SESSION_COOKIE, signedExisting, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 3,
      });
      return res;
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

    const signed = signCustomerSessionId(session.id as string);
    const res = NextResponse.json({
      ok: true,
      resumed: false,
      sessionId: session.id,
      signedToken: signed,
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
