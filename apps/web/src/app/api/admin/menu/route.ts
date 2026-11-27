import { NextResponse } from 'next/server';
import { z } from 'zod';
import { DietTypeSchema, StationSchema } from '@tabletap/core';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

const CreateItemSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  priceMinor: z.number().int().min(0).max(10_000_000),
  dietType: DietTypeSchema,
  station: StationSchema.default('Kitchen'),
  prepMinutes: z.number().int().min(1).max(120).default(10),
  tags: z.array(z.string().max(32)).max(10).default([]),
});

export async function GET() {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const client = createSupabaseUserClient(session.accessToken);
  const [{ data: categories }, { data: items }] = await Promise.all([
    client
      .from('categories')
      .select('id, name, sort_order, available_from, available_to')
      .eq('cafe_id', session.cafeId)
      .order('sort_order', { ascending: true }),
    client
      .from('menu_items')
      .select('id, category_id, name, description, price_minor, diet_type, tags, is_available, prep_minutes, station, sort_order')
      .eq('cafe_id', session.cafeId)
      .order('sort_order', { ascending: true }),
  ]);

  return NextResponse.json({ categories: categories ?? [], items: items ?? [] });
}

export async function POST(req: Request) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body: unknown = await req.json();
  const parsed = CreateItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid menu item payload' }, { status: 400 });
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: item, error } = await client
    .from('menu_items')
    .insert({
      cafe_id: session.cafeId,
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      price_minor: parsed.data.priceMinor,
      diet_type: parsed.data.dietType,
      station: parsed.data.station,
      prep_minutes: parsed.data.prepMinutes,
      tags: parsed.data.tags,
      is_available: true,
    })
    .select('id, category_id, name, description, price_minor, diet_type, tags, is_available, prep_minutes, station')
    .single();

  if (error || !item) {
    return NextResponse.json({ error: error?.message ?? 'Failed to create item' }, { status: 400 });
  }

  return NextResponse.json({ ok: true, item }, { status: 201 });
}
