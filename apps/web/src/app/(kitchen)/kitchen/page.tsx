import { redirect } from 'next/navigation';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';
import { PinLockGuard } from '@/components/kitchen/PinLockGuard';
import { KitchenBoard, type KdsMenuItem, type KdsOrder } from '@/components/kitchen/KitchenBoard';

export default async function KitchenBoardPage() {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen', 'waiter']);
  if (!session) {
    redirect('/kitchen/login');
  }

  const client = createSupabaseUserClient(session.accessToken);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [{ data: orders }, { data: menuItems }] = await Promise.all([
    client
      .from('orders')
      .select(
        `
        id, order_no, status, is_delayed, eta_minutes, eta_at, new_eta_at,
        customer_note, reject_reason, delay_reason, placed_at, accepted_at,
        tables ( label, zone ),
        order_items (
          id, item_id, name_snapshot, qty, note,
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

  return (
    <PinLockGuard staffName={session.displayName} role={session.role}>
      <KitchenBoard
        initialOrders={(orders ?? []) as unknown as KdsOrder[]}
        initialMenuItems={(menuItems ?? []) as KdsMenuItem[]}
      />
    </PinLockGuard>
  );
}
