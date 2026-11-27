import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';

const CreateTableSchema = z.object({
  label: z.string().min(1).max(32),
  zone: z.enum(['Indoor', 'Patio', 'Counter']),
  capacity: z.number().int().min(1).max(50),
});

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function GET() {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: tables, error } = await client
    .from('tables')
    .select('id, label, slug, zone, capacity, qr_version, active, needs_attention, created_at')
    .eq('cafe_id', session.cafeId)
    .order('label', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: activeSessions } = await client
    .from('table_sessions')
    .select('table_id')
    .eq('cafe_id', session.cafeId)
    .is('ended_at', null)
    .eq('blocked', false);

  const occupiedIds = new Set((activeSessions ?? []).map((s) => s.table_id as string));

  const enriched = (tables ?? []).map((t) => ({
    ...t,
    status: t.needs_attention
      ? 'Needs attention'
      : occupiedIds.has(t.id as string)
        ? 'Occupied'
        : 'Free',
  }));

  return NextResponse.json({ tables: enriched });
}

export async function POST(req: Request) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body: unknown = await req.json();
  const parsed = CreateTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid table payload' }, { status: 400 });
  }

  const rawSecret = crypto.randomBytes(16).toString('hex');
  const slug = slugify(parsed.data.label);
  if (!slug) {
    return NextResponse.json({ error: 'Invalid table label' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: table, error } = await client
    .from('tables')
    .insert({
      cafe_id: session.cafeId,
      label: parsed.data.label,
      slug,
      zone: parsed.data.zone,
      capacity: parsed.data.capacity,
      qr_secret_hash: sha256(rawSecret),
      qr_version: 1,
      active: true,
    })
    .select('id, label, slug, zone, capacity, qr_version, active, needs_attention')
    .single();

  if (error || !table) {
    return NextResponse.json({ error: error?.message ?? 'Failed to create table' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'table_created',
    meta: { table_id: table.id, label: table.label },
  });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return NextResponse.json(
    {
      ok: true,
      table,
      qrToken: rawSecret,
      qrUrl: `${appUrl}/t/${table.slug}?k=${rawSecret}`,
    },
    { status: 201 },
  );
}
