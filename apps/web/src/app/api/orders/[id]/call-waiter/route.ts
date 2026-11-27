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
  const { data: order } = await admin
    .from('orders')
    .select('id, cafe_id, table_id, status')
    .eq('id', id)
    .eq('table_id', session.tableId)
    .single();

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  await admin
    .from('tables')
    .update({ needs_attention: true })
    .eq('id', session.tableId);

  await admin.from('order_events').insert({
    cafe_id: order.cafe_id,
    order_id: order.id,
    type: 'waiter_called',
    from_status: order.status,
    to_status: order.status,
    actor_type: 'customer',
    actor_id: session.sessionId,
    payload: { table_id: session.tableId },
  });

  return NextResponse.json({ ok: true, needsAttention: true });
}
