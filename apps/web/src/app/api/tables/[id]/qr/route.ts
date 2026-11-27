import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { z } from 'zod';
import { requireStaffSession } from '@/lib/auth/staff';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffSession(['owner', 'manager']);
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid table id' }, { status: 400 });
  }

  const url = new URL(req.url);
  const format = url.searchParams.get('format') === 'png' ? 'png' : 'svg';
  const token = url.searchParams.get('token');
  if (!token) {
    return NextResponse.json(
      { error: 'Pass ?token=<qrToken> from creation or rotation to render QR' },
      { status: 400 },
    );
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: table } = await client
    .from('tables')
    .select('slug, label')
    .eq('id', id)
    .eq('cafe_id', session.cafeId)
    .single();

  if (!table) {
    return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const qrUrl = `${appUrl}/t/${table.slug}?k=${encodeURIComponent(token)}`;

  if (format === 'png') {
    const buffer = await QRCode.toBuffer(qrUrl, { type: 'png', margin: 2, width: 480 });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="table-${table.slug}.png"`,
      },
    });
  }

  const svg = await QRCode.toString(qrUrl, { type: 'svg', margin: 2, width: 320 });
  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Content-Disposition': `attachment; filename="table-${table.slug}.svg"`,
    },
  });
}
