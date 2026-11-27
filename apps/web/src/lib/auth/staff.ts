import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { StaffRole } from '@tabletap/core';
import { createSupabaseAdminClient, createSupabaseUserClient } from '@/lib/supabase/server';

export const STAFF_COOKIE_NAME = 'tt_staff_token';

export interface StaffSession {
  userId: string;
  email: string;
  cafeId: string;
  role: StaffRole;
  displayName: string;
  accessToken: string;
}

export function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(pin).digest('hex');
}

export async function getStaffSession(): Promise<StaffSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(STAFF_COOKIE_NAME)?.value;
  if (!token) return null;

  const admin = createSupabaseAdminClient();
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return null;

  // Query staff_profiles as the authenticated user so RLS is enforced too
  const userClient = createSupabaseUserClient(token);
  const { data: profile, error: profErr } = await userClient
    .from('staff_profiles')
    .select('id, cafe_id, role, display_name, active')
    .eq('id', userData.user.id)
    .eq('active', true)
    .single();

  if (profErr || !profile) return null;

  return {
    userId: profile.id as string,
    email: userData.user.email ?? '',
    cafeId: profile.cafe_id as string,
    role: profile.role as StaffRole,
    displayName: profile.display_name as string,
    accessToken: token,
  };
}

export async function requireStaffSession(
  allowedRoles?: readonly StaffRole[],
): Promise<StaffSession | null> {
  const session = await getStaffSession();
  if (!session) return null;
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return null;
  }
  return session;
}

export function staffCookieOptions(maxAgeSeconds = 60 * 60 * 12) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
