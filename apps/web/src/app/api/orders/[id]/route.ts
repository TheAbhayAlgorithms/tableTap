import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';

export async function GET(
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
    .select(
      `
      id, cafe_id, table_id, session_id, order_no, status, is_delayed,
      eta_minutes, eta_at, new_eta_at, delay_reason, reject_reason,
      customer_note, subtotal_minor, tax_minor, service_minor, total_minor,
      placed_at, accepted_at, ready_at, served_at,
      tables ( label, slug ),
      order_items (
        id, item_id, name_snapshot, unit_price_minor, qty, note, status,
        order_item_modifiers ( id, name_snapshot, price_delta_minor )
      )
    `,
    )
    .eq('id', id)
    .eq('table_id', session.tableId)
    .single();

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const { data: events } = await admin
    .from('order_events')
    .select('id, type, from_status, to_status, actor_type, payload, created_at')
    .eq('order_id', id)
    .order('created_at', { ascending: true });

  const { data: cafe } = await admin
    .from('cafes')
    .select('name, currency, settings')
    .eq('id', session.cafeId)
    .single();

  return NextResponse.json({
    order: {
      ...order,
      is_own_order: order.session_id === session.sessionId,
    },
    events: events ?? [],
    cafe: cafe ?? null,
  });
}
