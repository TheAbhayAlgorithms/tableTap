import { notFound } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';
import { OrderTracker, type TrackedOrder } from '@/components/customer/OrderTracker';

export default async function CustomerOrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ tableSlug: string; id: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { tableSlug, id } = await params;
  const { k } = await searchParams;
  const session = await getActiveCustomerSession();

  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from('orders')
    .select(
      `
      id, cafe_id, table_id, session_id, order_no, status, is_delayed,
      eta_minutes, eta_at, new_eta_at, delay_reason, reject_reason,
      total_minor, placed_at, accepted_at, ready_at, served_at,
      tables ( label, slug )
    `,
    )
    .eq('id', id)
    .single();

  if (!order) notFound();

  const tableRel = order.tables as unknown as { label: string; slug: string } | null;
  if (!tableRel || tableRel.slug !== tableSlug) notFound();

  if (session && session.tableId !== order.table_id) notFound();

  const { data: cafe } = await admin
    .from('cafes')
    .select('currency, settings')
    .eq('id', order.cafe_id)
    .single();

  const settings = (cafe?.settings ?? {}) as { response_timeout_minutes?: number };

  const tracked: TrackedOrder = {
    id: order.id as string,
    order_no: order.order_no as string,
    status: order.status as TrackedOrder['status'],
    is_delayed: order.is_delayed as boolean,
    eta_minutes: order.eta_minutes as number | null,
    eta_at: order.eta_at as string | null,
    new_eta_at: order.new_eta_at as string | null,
    delay_reason: order.delay_reason as string | null,
    reject_reason: order.reject_reason as string | null,
    total_minor: order.total_minor as number,
    placed_at: order.placed_at as string,
    accepted_at: order.accepted_at as string | null,
    ready_at: order.ready_at as string | null,
    served_at: order.served_at as string | null,
    is_own_order: session ? order.session_id === session.sessionId : false,
  };

  return (
    <OrderTracker
      initialOrder={tracked}
      tableLabel={tableRel.label}
      tableSlug={tableSlug}
      qrToken={k}
      currency={(cafe?.currency as string) ?? 'INR'}
      responseTimeoutMinutes={settings.response_timeout_minutes ?? 3}
    />
  );
}
