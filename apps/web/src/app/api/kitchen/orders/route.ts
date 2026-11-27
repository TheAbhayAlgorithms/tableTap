import { NextResponse } from 'next/server';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export async function GET() {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen', 'waiter']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [{ data: orders, error: ordErr }, { data: menuItems }] = await Promise.all([
    client
      .from('orders')
      .select(
        `
        id, table_id, session_id, order_no, status, is_delayed,
        eta_minutes, eta_at, new_eta_at, delay_reason, reject_reason,
        customer_note, total_minor, placed_at, accepted_at, ready_at, served_at,
        tables ( label, zone ),
        order_items (
          id, item_id, name_snapshot, unit_price_minor, qty, note, status,
          order_item_modifiers ( id, name_snapshot, price_delta_minor )
        )
      `,
      )
      .eq('cafe_id', session.cafeId)
      .gte('placed_at', startOfDay.toISOString())
      .order('placed_at', { ascending: true }),
    client
      .from('menu_items')
      .select('id, name, station, is_available, prep_minutes')
      .eq('cafe_id', session.cafeId)
      .order('name', { ascending: true }),
  ]);

  if (ordErr) {
    return NextResponse.json({ error: ordErr.message }, { status: 500 });
  }

  return NextResponse.json({
    orders: orders ?? [],
    menuItems: menuItems ?? [],
  });
}
