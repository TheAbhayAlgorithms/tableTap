import { NextResponse } from 'next/server';
import { computeOrderPricing, PlaceOrderInputSchema } from '@tabletap/core';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import { verifyRotatingTableCode } from '@/lib/auth/occupancy';

export async function GET() {
  const session = await getActiveCustomerSession();
  if (!session) {
    return NextResponse.json({ error: 'Active table session required' }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: orders, error } = await admin
    .from('orders')
    .select(
      'id, session_id, order_no, status, is_delayed, eta_minutes, eta_at, new_eta_at, delay_reason, reject_reason, customer_note, subtotal_minor, tax_minor, service_minor, total_minor, placed_at, accepted_at, ready_at, served_at',
    )
    .eq('cafe_id', session.cafeId)
    .eq('table_id', session.tableId)
    .order('placed_at', { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const enriched = (orders ?? []).map((o) => ({
    ...o,
    is_own_order: o.session_id === session.sessionId,
  }));

  return NextResponse.json({ orders: enriched });
}

export async function POST(req: Request) {
  const session = await getActiveCustomerSession();
  if (!session) {
    return NextResponse.json({ error: 'Active table session required' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = PlaceOrderInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order payload' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // 1. Idempotency check: return existing order if already placed with this key
  const { data: existingOrder } = await admin
    .from('orders')
    .select('*')
    .eq('idempotency_key', parsed.data.idempotencyKey)
    .eq('session_id', session.sessionId)
    .maybeSingle();

  if (existingOrder) {
    return NextResponse.json({ ok: true, idempotentReplay: true, order: existingOrder });
  }

  // 1b. Rate limits: max 5 orders per 10 min per session & per table; 100 per cafe
  const tenMinMs = 10 * 60_000;
  const sessLimit = checkRateLimit(`order-sess:${session.sessionId}`, 5, tenMinMs);
  if (!sessLimit.allowed) {
    return NextResponse.json(
      { error: `Order rate limit exceeded. Try again in ${sessLimit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }
  const tblLimit = checkRateLimit(`order-table:${session.tableId}`, 5, tenMinMs);
  if (!tblLimit.allowed) {
    return NextResponse.json(
      { error: `Table order rate limit exceeded. Try again in ${tblLimit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }
  const cafeLimit = checkRateLimit(`order-cafe:${session.cafeId}`, 100, tenMinMs);
  if (!cafeLimit.allowed) {
    return NextResponse.json({ error: 'Cafe order rate limit exceeded.' }, { status: 429 });
  }

  // 2. Load cafe pricing & occupancy gate config
  const { data: cafe, error: cafeErr } = await admin
    .from('cafes')
    .select('tax_pct, service_pct, settings')
    .eq('id', session.cafeId)
    .single();
  if (cafeErr || !cafe) {
    return NextResponse.json({ error: 'Cafe not found' }, { status: 404 });
  }

  const settings = (cafe.settings ?? {}) as { occupancy_gate?: string };
  if (settings.occupancy_gate === 'code' && !session.confirmedByStaff) {
    if (!parsed.data.tableCode || !verifyRotatingTableCode(session.cafeId, parsed.data.tableCode)) {
      return NextResponse.json(
        { error: 'Please enter the 4-digit table code shown at the counter.' },
        { status: 403 },
      );
    }
    await admin
      .from('table_sessions')
      .update({ confirmed_by_staff: true })
      .eq('id', session.sessionId);
  }

  // 3. Load authoritative menu items & modifier options from DB
  const itemIds = [...new Set(parsed.data.items.map((i) => i.itemId))];
  const modIds = [...new Set(parsed.data.items.flatMap((i) => i.modifierOptionIds))];

  const { data: dbItems, error: itemsErr } = await admin
    .from('menu_items')
    .select('id, name, price_minor, is_available')
    .eq('cafe_id', session.cafeId)
    .in('id', itemIds);

  if (itemsErr || !dbItems) {
    return NextResponse.json({ error: 'Could not verify menu items' }, { status: 500 });
  }
  const itemMap = new Map(dbItems.map((i) => [i.id as string, i]));

  let modMap = new Map<string, { id: string; name: string; price_delta_minor: number; is_available: boolean }>();
  if (modIds.length > 0) {
    const { data: dbMods } = await admin
      .from('modifier_options')
      .select('id, name, price_delta_minor, is_available')
      .eq('cafe_id', session.cafeId)
      .in('id', modIds);
    modMap = new Map((dbMods ?? []).map((m) => [m.id as string, m as { id: string; name: string; price_delta_minor: number; is_available: boolean }]));
  }

  // 4. Verify availability & build server-side priced line items
  const pricedLines: Array<{
    itemId: string;
    nameSnapshot: string;
    unitPriceMinor: number;
    qty: number;
    note: string | null;
    modifiers: Array<{ nameSnapshot: string; priceDeltaMinor: number }>;
  }> = [];

  for (const reqItem of parsed.data.items) {
    const dbItem = itemMap.get(reqItem.itemId);
    if (!dbItem) {
      return NextResponse.json({ error: 'One or more menu items do not exist' }, { status: 400 });
    }
    if (!dbItem.is_available) {
      return NextResponse.json(
        { error: `${dbItem.name} is currently unavailable` },
        { status: 409 },
      );
    }

    const modifiers: Array<{ nameSnapshot: string; priceDeltaMinor: number }> = [];
    for (const mId of reqItem.modifierOptionIds) {
      const dbMod = modMap.get(mId);
      if (!dbMod || !dbMod.is_available) {
        return NextResponse.json({ error: 'Selected modifier is unavailable' }, { status: 409 });
      }
      modifiers.push({
        nameSnapshot: dbMod.name,
        priceDeltaMinor: dbMod.price_delta_minor,
      });
    }

    pricedLines.push({
      itemId: dbItem.id as string,
      nameSnapshot: dbItem.name as string,
      unitPriceMinor: dbItem.price_minor as number,
      qty: reqItem.qty,
      note: reqItem.note ?? null,
      modifiers,
    });
  }

  const pricing = computeOrderPricing(
    pricedLines.map((l) => ({
      unitPriceMinor: l.unitPriceMinor,
      modifierDeltasMinor: l.modifiers.map((m) => m.priceDeltaMinor),
      qty: l.qty,
    })),
    Number(cafe.tax_pct),
    Number(cafe.service_pct),
  );

  // 5. Generate daily order_no
  const { data: orderNo, error: seqErr } = await admin.rpc('next_order_no', {
    p_cafe_id: session.cafeId,
  });
  if (seqErr || !orderNo) {
    return NextResponse.json({ error: 'Failed to allocate order number' }, { status: 500 });
  }

  // 6. Insert order
  const { data: order, error: orderErr } = await admin
    .from('orders')
    .insert({
      cafe_id: session.cafeId,
      table_id: session.tableId,
      session_id: session.sessionId,
      order_no: orderNo as string,
      status: 'PLACED',
      customer_note: parsed.data.customerNote ?? null,
      subtotal_minor: pricing.subtotalMinor,
      tax_minor: pricing.taxMinor,
      service_minor: pricing.serviceMinor,
      total_minor: pricing.totalMinor,
      idempotency_key: parsed.data.idempotencyKey,
    })
    .select('*')
    .single();

  if (orderErr) {
    // Handle concurrent race on unique idempotency_key
    if (orderErr.code === '23505') {
      const { data: raceOrder } = await admin
        .from('orders')
        .select('*')
        .eq('idempotency_key', parsed.data.idempotencyKey)
        .eq('session_id', session.sessionId)
        .single();
      if (raceOrder) {
        return NextResponse.json({ ok: true, idempotentReplay: true, order: raceOrder });
      }
    }
    return NextResponse.json({ error: orderErr.message }, { status: 500 });
  }

  // 7. Insert order_items + modifiers + initial order_event
  for (const line of pricedLines) {
    const { data: oi, error: oiErr } = await admin
      .from('order_items')
      .insert({
        cafe_id: session.cafeId,
        order_id: order.id,
        item_id: line.itemId,
        name_snapshot: line.nameSnapshot,
        unit_price_minor: line.unitPriceMinor,
        qty: line.qty,
        note: line.note,
      })
      .select('id')
      .single();
    if (oiErr || !oi) continue;

    if (line.modifiers.length > 0) {
      await admin.from('order_item_modifiers').insert(
        line.modifiers.map((m) => ({
          cafe_id: session.cafeId,
          order_item_id: oi.id,
          name_snapshot: m.nameSnapshot,
          price_delta_minor: m.priceDeltaMinor,
        })),
      );
    }
  }

  await admin.from('order_events').insert({
    cafe_id: session.cafeId,
    order_id: order.id,
    type: 'order_placed',
    from_status: null,
    to_status: 'PLACED',
    actor_type: 'customer',
    actor_id: session.sessionId,
    payload: { total_minor: pricing.totalMinor },
  });

  return NextResponse.json({ ok: true, idempotentReplay: false, order }, { status: 201 });
}
