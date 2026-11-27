import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient, createSupabaseAnonClient } from '@/lib/supabase/server';
import { hashPin, STAFF_COOKIE_NAME, staffCookieOptions } from '@/lib/auth/staff';
import { checkRateLimit, resetRateLimit } from '@/lib/auth/rate-limit';

const PinLoginSchema = z.object({
  cafeSlug: z.string().min(1).max(64).default('brew-and-bite'),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'),
});

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const parsed = PinLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'PIN must be 4 to 6 digits' }, { status: 400 });
    }

    const rateKey = `pin-login:${parsed.data.cafeSlug}`;
    const limit = checkRateLimit(rateKey, 5, 5 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many PIN attempts. Locked for ${limit.retryAfterSeconds}s.` },
        { status: 429 },
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: cafe } = await admin
      .from('cafes')
      .select('id')
      .eq('slug', parsed.data.cafeSlug)
      .single();

    if (!cafe) {
      return NextResponse.json({ error: 'Cafe not found' }, { status: 404 });
    }

    const pinHash = hashPin(parsed.data.pin);
    // Prefer kitchen/waiter/manager/owner matching this PIN in the cafe
    const { data: profiles } = await admin
      .from('staff_profiles')
      .select('id, cafe_id, role, display_name, active')
      .eq('cafe_id', cafe.id)
      .eq('pin_hash', pinHash)
      .eq('active', true);

    const profile =
      profiles?.find((p) => p.role === 'kitchen') ??
      profiles?.find((p) => p.role === 'waiter') ??
      profiles?.[0];

    if (!profile) {
      return NextResponse.json({ error: 'Invalid PIN' }, { status: 401 });
    }

    const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(
      profile.id as string,
    );
    if (userErr || !userRes.user?.email) {
      return NextResponse.json({ error: 'Staff auth account missing' }, { status: 500 });
    }

    // Mint a short-lived magiclink token and exchange it server-side for a real Supabase session
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: userRes.user.email,
    });
    if (linkErr || !linkData.properties?.hashed_token) {
      return NextResponse.json({ error: 'Could not establish session' }, { status: 500 });
    }

    const anon = createSupabaseAnonClient();
    const { data: otpData, error: otpErr } = await anon.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    });

    if (otpErr || !otpData.session) {
      return NextResponse.json({ error: 'Could not verify PIN session' }, { status: 500 });
    }

    resetRateLimit(rateKey);

    await admin.from('audit_log').insert({
      cafe_id: profile.cafe_id,
      actor_id: profile.id,
      action: 'staff_pin_login',
      meta: { role: profile.role },
    });

    const res = NextResponse.json({
      ok: true,
      staff: {
        userId: profile.id,
        cafeId: profile.cafe_id,
        role: profile.role,
        displayName: profile.display_name,
      },
    });
    res.cookies.set(
      STAFF_COOKIE_NAME,
      otpData.session.access_token,
      staffCookieOptions(60 * 60 * 8),
    );
    return res;
  } catch {
    return NextResponse.json({ error: 'PIN login failed' }, { status: 500 });
  }
}
