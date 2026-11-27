import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveCustomerSession();
  if (!session) {
    return NextResponse.json({ error: 'Active table session required' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: order, error } = await admin
    .from('orders')
    .select('id, status, session_id, cafe_id')
    .eq('id', id)
    .eq('session_id', session.sessionId)
    .single();

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found for your session' }, { status: 404 });
  }

  if (order.status !== 'PLACED') {
    return NextResponse.json(
      { error: 'Orders can only be cancelled while PLACED. Please call a waiter.' },
      { status: 409 },
    );
  }

  const { data: updated, error: updErr } = await admin
    .from('orders')
    .update({ status: 'CANCELLED_BY_CUSTOMER' })
    .eq('id', id)
    .eq('status', 'PLACED')
    .select('*')
    .single();

  if (updErr || !updated) {
    return NextResponse.json({ error: 'Order could not be cancelled' }, { status: 409 });
  }

  await admin.from('order_events').insert({
    cafe_id: order.cafe_id,
    order_id: id,
    type: 'status_change',
    from_status: 'PLACED',
    to_status: 'CANCELLED_BY_CUSTOMER',
    actor_type: 'customer',
    actor_id: session.sessionId,
    payload: {},
  });

  return NextResponse.json({ ok: true, order: updated });
}
