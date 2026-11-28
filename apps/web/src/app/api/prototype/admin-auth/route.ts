import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const PinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits'),
});

export function verifyPrototypeAdminPin(pin: string): boolean {
  const expected = process.env.PROTOTYPE_ADMIN_PIN ?? '123456';
  return pin === expected;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Enter a 6-digit PIN' },
        { status: 400 },
      );
    }

    if (!verifyPrototypeAdminPin(parsed.data.pin)) {
      return NextResponse.json({ error: 'Incorrect 6-digit PIN' }, { status: 401 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}
