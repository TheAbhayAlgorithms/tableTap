import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import QRCode from 'qrcode';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid table id' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: existing, error: fetchErr } = await client
    .from('tables')
    .select('id, slug, label, qr_version')
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  }

  const newToken = crypto.randomBytes(16).toString('hex');
  const nextVersion = (existing.qr_version as number) + 1;

  const { error: updErr } = await client
    .from('tables')
    .update({
      qr_secret_hash: sha256(newToken),
      qr_version: nextVersion,
    })
    .eq('id', id)
    .eq('cafe_id', session.cafeId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'qr_rotated',
    meta: { table_id: id, label: existing.label, qr_version: nextVersion },
  });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const qrUrl = `${appUrl}/t/${existing.slug}?k=${newToken}`;
  const svg = await QRCode.toString(qrUrl, { type: 'svg', margin: 2, width: 280 });

  return NextResponse.json({
    ok: true,
    qrVersion: nextVersion,
    qrToken: newToken,
    qrUrl,
    svg,
  });
}
