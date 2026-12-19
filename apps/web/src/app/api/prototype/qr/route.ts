import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';

export const dynamic = 'force-dynamic';

function resolveMenuUrl(req: NextRequest): string {
  const forwardedHost = req.headers.get('x-forwarded-host');
  const forwardedProto = req.headers.get('x-forwarded-proto') ?? 'https';

  const origin = forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : req.nextUrl.origin;

  return `${origin.replace(/\/$/, '')}/menu`;
}

export async function GET(req: NextRequest) {
  const menuUrl = resolveMenuUrl(req);
  const format = req.nextUrl.searchParams.get('format') === 'svg' ? 'svg' : 'png';

  if (format === 'svg') {
    const svg = await QRCode.toString(menuUrl, { type: 'svg', margin: 2, width: 512 });
    return new NextResponse(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Content-Disposition': 'attachment; filename="tabletap-menu-qr.svg"',
        'Cache-Control': 'no-store',
      },
    });
  }

  const buffer = await QRCode.toBuffer(menuUrl, { type: 'png', margin: 2, width: 512 });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="tabletap-menu-qr.png"',
      'Cache-Control': 'no-store',
    },
  });
}
