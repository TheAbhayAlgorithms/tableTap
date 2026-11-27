import { NextResponse } from 'next/server';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export async function GET() {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: orders, error } = await client
    .from('orders')
    .select('order_no, status, subtotal_minor, tax_minor, service_minor, total_minor, is_delayed, placed_at')
    .eq('cafe_id', session.cafeId)
    .order('placed_at', { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const header = 'order_no,status,subtotal_minor,tax_minor,service_minor,total_minor,is_delayed,placed_at';
  const rows = (orders ?? []).map((o) =>
    [
      o.order_no,
      o.status,
      o.subtotal_minor,
      o.tax_minor,
      o.service_minor,
      o.total_minor,
      o.is_delayed,
      o.placed_at,
    ].join(','),
  );

  return new NextResponse([header, ...rows].join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="tabletap-orders-report.csv"',
    },
  });
}
