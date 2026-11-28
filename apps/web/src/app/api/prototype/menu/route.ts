import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  addMenuItem,
  deleteMenuItem,
  listMenuItems,
  verifyPrototypeAdminPin,
} from '@/lib/prototype/store';

export const dynamic = 'force-dynamic';

const CreateMenuItemSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, '6-digit PIN required'),
  name: z.string().trim().min(2, 'Item name is required').max(80),
  category: z.enum([
    'Coffee & Drinks',
    'Sandwiches & Bites',
    'Mains & Bowls',
    'Bakery & Desserts',
  ]),
  description: z.string().trim().min(2, 'Short description is required').max(240),
  price: z.number().min(0, 'Price must be 0 or higher').max(100000),
  tag: z.string().trim().max(24).optional(),
});

const DeleteMenuItemSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, '6-digit PIN required'),
  id: z.string().min(1),
});

export async function GET() {
  return NextResponse.json(
    { items: listMenuItems() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid menu item' },
        { status: 400 },
      );
    }

    if (!verifyPrototypeAdminPin(parsed.data.pin)) {
      return NextResponse.json({ error: 'Unauthorized: invalid PIN' }, { status: 401 });
    }

    const item = addMenuItem({
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description,
      price: parsed.data.price,
      tag: parsed.data.tag,
    });

    return NextResponse.json({ item, items: listMenuItems() }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to add menu item' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DeleteMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request' },
        { status: 400 },
      );
    }

    if (!verifyPrototypeAdminPin(parsed.data.pin)) {
      return NextResponse.json({ error: 'Unauthorized: invalid PIN' }, { status: 401 });
    }

    const removed = deleteMenuItem(parsed.data.id);
    if (!removed) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    return NextResponse.json({ items: listMenuItems() });
  } catch {
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }
}
