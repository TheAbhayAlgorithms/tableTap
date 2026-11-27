import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: updated, error } = await client
    .from('table_sessions')
    .update({ blocked: true, ended_at: new Date().toISOString() })
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .select('id, blocked')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Session not found' }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'session_blocked',
    meta: { session_id: id },
  });

  return NextResponse.json({ ok: true, session: updated });
}
