import { NextResponse } from 'next/server';
import { z } from 'zod';
import { OccupancyGateSchema } from '@tabletap/core';
import { contrastRatio } from '@tabletap/ui';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';

const SettingsUpdateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  taxPct: z.number().min(0).max(50).optional(),
  servicePct: z.number().min(0).max(30).optional(),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  occupancyGate: OccupancyGateSchema.optional(),
  responseTimeoutMinutes: z.number().int().min(1).max(30).optional(),
  retentionDays: z.number().int().min(7).max(365).optional(),
});

export async function PATCH(req: Request) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body: unknown = await req.json();
  const parsed = SettingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
  }

  if (parsed.data.accentHex) {
    const ratio = contrastRatio(parsed.data.accentHex, '#ffffff');
    if (ratio < 4.5) {
      return NextResponse.json(
        { error: `Accent colour fails WCAG AA contrast (${ratio.toFixed(2)}:1 < 4.5:1 against white)` },
        { status: 400 },
      );
    }
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: current } = await client
    .from('cafes')
    .select('settings, theme')
    .eq('id', session.cafeId)
    .single();

  const nextSettings = {
    ...((current?.settings as Record<string, unknown>) ?? {}),
    ...(parsed.data.occupancyGate ? { occupancy_gate: parsed.data.occupancyGate } : {}),
    ...(parsed.data.responseTimeoutMinutes !== undefined
      ? { response_timeout_minutes: parsed.data.responseTimeoutMinutes }
      : {}),
    ...(parsed.data.retentionDays !== undefined
      ? { retention_days: parsed.data.retentionDays }
      : {}),
  };

  const nextTheme = {
    ...((current?.theme as Record<string, unknown>) ?? {}),
    ...(parsed.data.accentHex ? { accent: parsed.data.accentHex } : {}),
  };

  const { data: updated, error } = await client
    .from('cafes')
    .update({
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.taxPct !== undefined ? { tax_pct: parsed.data.taxPct } : {}),
      ...(parsed.data.servicePct !== undefined ? { service_pct: parsed.data.servicePct } : {}),
      settings: nextSettings,
      theme: nextTheme,
    })
    .eq('id', session.cafeId)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Update failed' }, { status: 500 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from('audit_log').insert({
    cafe_id: session.cafeId,
    actor_id: session.userId,
    action: 'cafe_settings_updated',
    meta: parsed.data,
  });

  return NextResponse.json({ ok: true, cafe: updated });
}
