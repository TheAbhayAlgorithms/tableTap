import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

const UpdateTableSchema = z.object({
  label: z.string().min(1).max(32).optional(),
  zone: z.enum(['Indoor', 'Patio', 'Counter']).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  active: z.boolean().optional(),
  needs_attention: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid table id' }, { status: 400 });
  }

  const body: unknown = await req.json();
  const parsed = UpdateTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid table update payload' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: updated, error } = await client
    .from('tables')
    .update(parsed.data)
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .select('id, label, slug, zone, capacity, qr_version, active, needs_attention')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Table not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, table: updated });
}
