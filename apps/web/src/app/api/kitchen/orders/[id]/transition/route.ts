import { NextResponse } from 'next/server';
import { z } from 'zod';
import { TransitionOrderInputSchema } from '@tabletap/core';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen', 'waiter']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = TransitionOrderInputSchema.safeParse({
    ...(typeof raw === 'object' && raw !== null ? raw : {}),
    orderId: id,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid transition payload' },
      { status: 400 },
    );
  }

  const payload: Record<string, unknown> = {};
  if (parsed.data.etaMinutes !== undefined) {
    payload.eta_minutes = parsed.data.etaMinutes;
  }
  if (parsed.data.rejectReason !== undefined) {
    payload.reason = parsed.data.rejectReason;
  }
  if (parsed.data.rejectNote !== undefined) {
    payload.note = parsed.data.rejectNote;
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data, error } = await client.rpc('transition_order', {
    p_order_id: id,
    p_to_status: parsed.data.toStatus,
    p_payload: payload,
  });

  if (error) {
    const status = error.message.toLowerCase().includes('unauthorized') ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  if (parsed.data.toStatus === 'ACCEPTED' && data && typeof data === 'object' && 'session_id' in data) {
    await client
      .from('table_sessions')
      .update({ confirmed_by_staff: true })
      .eq('id', (data as { session_id: string }).session_id);
  }

  return NextResponse.json({ ok: true, order: data });
}
