import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient, createSupabaseAnonClient } from '@/lib/supabase/server';
import { STAFF_COOKIE_NAME, staffCookieOptions } from '@/lib/auth/staff';
import { checkRateLimit } from '@/lib/auth/rate-limit';

const LoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(6).max(128),
});

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password format' }, { status: 400 });
    }

    const limit = checkRateLimit(`staff-login:${parsed.data.email.toLowerCase()}`, 10, 5 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429 },
      );
    }

    const anon = createSupabaseAnonClient();
    const { data, error } = await anon.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.session || !data.user) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const { data: profile, error: profErr } = await admin
      .from('staff_profiles')
      .select('id, cafe_id, role, display_name, active')
      .eq('id', data.user.id)
      .eq('active', true)
      .single();

    if (profErr || !profile) {
      return NextResponse.json({ error: 'Staff profile inactive or not found' }, { status: 403 });
    }

    await admin.from('audit_log').insert({
      cafe_id: profile.cafe_id,
      actor_id: profile.id,
      action: 'staff_login',
      meta: { role: profile.role, method: 'password' },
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
    res.cookies.set(STAFF_COOKIE_NAME, data.session.access_token, staffCookieOptions());
    return res;
  } catch {
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
