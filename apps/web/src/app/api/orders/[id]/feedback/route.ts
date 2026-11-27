import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';

const FeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
});

export async function POST(
  req: Request,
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

  const body: unknown = await req.json();
  const parsed = FeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Rating must be an integer 1..5' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from('orders')
    .select('id, cafe_id, status, session_id')
    .eq('id', id)
    .eq('session_id', session.sessionId)
    .single();

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  if (order.status !== 'SERVED') {
    return NextResponse.json({ error: 'Feedback is available after order is SERVED' }, { status: 409 });
  }

  const { error } = await admin.from('feedback').upsert(
    {
      cafe_id: order.cafe_id,
      order_id: order.id,
      rating: parsed.data.rating,
    },
    { onConflict: 'order_id' },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
