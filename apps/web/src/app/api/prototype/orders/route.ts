import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PROTOTYPE_MENU_ITEMS } from '@/lib/prototype/menu';
import { createOrder, getOrderById, listOrders, updateOrder } from '@/lib/prototype/store';

export const dynamic = 'force-dynamic';

const CreateOrderSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(20),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1, 'Select at least one item'),
});

const PatchOrderSchema = z.object({
  id: z.string().min(1),
  action: z.enum(['ACCEPT', 'READY', 'SERVED']),
  estimatedMinutes: z.number().int().min(1).max(180).optional(),
});

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (id) {
    const order = getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    return NextResponse.json({ order }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ orders: listOrders() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid order data' },
        { status: 400 },
      );
    }

    const menuMap = new Map(PROTOTYPE_MENU_ITEMS.map((item) => [item.id, item]));
    const resolvedItems = [];

    for (const entry of parsed.data.items) {
      const menuItem = menuMap.get(entry.itemId);
      if (!menuItem) {
        return NextResponse.json({ error: `Unknown menu item: ${entry.itemId}` }, { status: 400 });
      }
      resolvedItems.push({
        itemId: menuItem.id,
        name: menuItem.name,
        quantity: entry.quantity,
      });
    }

    const order = createOrder(parsed.data.tableNumber, resolvedItems);
    return NextResponse.json({ order }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to place order' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PatchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
        { status: 400 },
      );
    }

    if (parsed.data.action === 'ACCEPT' && !parsed.data.estimatedMinutes) {
      return NextResponse.json(
        { error: 'Please enter estimated preparation time in minutes' },
        { status: 400 },
      );
    }

    const updated = updateOrder(
      parsed.data.id,
      parsed.data.action,
      parsed.data.estimatedMinutes,
    );
    if (!updated) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
