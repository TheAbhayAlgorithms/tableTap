import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

const ToggleSchema = z.object({
  isAvailable: z.boolean(),
});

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
    return NextResponse.json({ error: 'Invalid item id' }, { status: 400 });
  }

  const body: unknown = await req.json();
  const parsed = ToggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data, error } = await client.rpc('toggle_item_availability', {
    p_item_id: id,
    p_is_available: parsed.data.isAvailable,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, item: data });
}
