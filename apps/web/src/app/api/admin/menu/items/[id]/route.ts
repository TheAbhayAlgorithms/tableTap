import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

const UpdateItemSchema = z.object({
  is_available: z.boolean().optional(),
  price_minor: z.number().int().min(0).max(10_000_000).optional(),
  prep_minutes: z.number().int().min(1).max(120).optional(),
  name: z.string().min(1).max(120).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid item id' }, { status: 400 });
  }

  const body: unknown = await req.json();
  const parsed = UpdateItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: item, error } = await client
    .from('menu_items')
    .update(parsed.data)
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .select('id, category_id, name, price_minor, diet_type, is_available, prep_minutes, station')
    .single();

  if (error || !item) {
    return NextResponse.json({ error: error?.message ?? 'Item not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item });
}
