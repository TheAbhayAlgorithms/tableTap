import { NextResponse } from 'next/server';
import { z } from 'zod';
import { StaffRoleSchema } from '@tabletap/core';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';
import { hashPin, requireStaffSession } from '@/lib/auth/staff';

export async function GET() {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden: owner or manager required' }, { status: 403 });
  }

  const userClient = createSupabaseUserClient(session.accessToken);
  const { data: staff, error } = await userClient
    .from('staff_profiles')
    .select('id, role, display_name, active, created_at')
    .eq('cafe_id', session.cafeId)
    .order('created_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ staff });
}

const InviteSchema = z.object({
  email: z.string().email().max(254),
  displayName: z.string().min(2).max(80),
  role: StaffRoleSchema,
  pin: z
    .string()
    .regex(/^\d{4,6}$/)
    .optional(),
});

export async function POST(req: Request) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden: owner or manager required' }, { status: 403 });
  }

  const body: unknown = await req.json();
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid staff invite payload' }, { status: 400 });
  }

  if (parsed.data.role === 'owner' && session.role !== 'owner') {
    return NextResponse.json({ error: 'Only an owner can invite another owner' }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();

  // Check if auth user already exists or create/invite
  const { data: listData } = await admin.auth.admin.listUsers();
  const existing = listData?.users.find(
    (u) => u.email?.toLowerCase() === parsed.data.email.toLowerCase(),
  );

  let targetUserId: string;
  if (existing) {
    targetUserId = existing.id;
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: parsed.data.email,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message ?? 'Could not create staff user' },
        { status: 500 },
      );
    }
    targetUserId = created.user.id;
  }

  const { data: profile, error: profErr } = await admin
    .from('staff_profiles')
    .upsert(
      {
        id: targetUserId,
        cafe_id: session.cafeId,
        role: parsed.data.role,
        display_name: parsed.data.displayName,
        pin_hash: parsed.data.pin ? hashPin(parsed.data.pin) : null,
        active: true,
      },
      { onConflict: 'id' },
    )
    .select('id, role, display_name, active, created_at')
    .single();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'staff_invited',
    meta: { target_user_id: targetUserId, role: parsed.data.role },
  });

  return NextResponse.json({ ok: true, staff: profile }, { status: 201 });
}
