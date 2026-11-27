import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SetDelayInputSchema } from '@tabletap/core';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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

  const parsed = SetDelayInputSchema.safeParse({
    ...(typeof raw === 'object' && raw !== null ? raw : {}),
    orderId: id,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid delay payload' },
      { status: 400 },
    );
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data, error } = await client.rpc('set_delay', {
    p_order_id: id,
    p_add_minutes: parsed.data.addMinutes ?? null,
    p_new_eta_minutes: parsed.data.newEtaMinutes ?? null,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, order: data });
}
