import { NextResponse } from 'next/server';
import { z } from 'zod';
import { StaffRoleSchema } from '@tabletap/core';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';
import { requireStaffSession } from '@/lib/auth/staff';

const UpdateStaffSchema = z.object({
  role: StaffRoleSchema.optional(),
  active: z.boolean().optional(),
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
    return NextResponse.json({ error: 'Invalid staff id' }, { status: 400 });
  }

  const body: unknown = await req.json();
  const parsed = UpdateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
  }

  if (id === session.userId && parsed.data.active === false) {
    return NextResponse.json({ error: 'Cannot deactivate your own account' }, { status: 400 });
  }

  const userClient = createSupabaseUserClient(session.accessToken);
  const { data: updated, error } = await userClient
    .from('staff_profiles')
    .update(parsed.data)
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .select('id, role, display_name, active')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Staff not found' }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'staff_updated',
    meta: { target_user_id: id, changes: parsed.data },
  });

  return NextResponse.json({ ok: true, staff: updated });
}
