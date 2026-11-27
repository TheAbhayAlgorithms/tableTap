import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const CUSTOMER_SESSION_COOKIE = 'tt_customer_session';

function getHmacSecret(): string {
  return process.env.SESSION_HMAC_SECRET ?? 'dev-only-session-hmac-secret-change-in-production';
}

export function signCustomerSessionId(sessionId: string): string {
  const sig = crypto.createHmac('sha256', getHmacSecret()).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

export function verifySignedCustomerSession(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig) return null;

  const expected = crypto.createHmac('sha256', getHmacSecret()).update(sessionId).digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  return sessionId;
}

export interface ActiveCustomerSession {
  sessionId: string;
  cafeId: string;
  tableId: string;
  tableLabel: string;
  tableSlug: string;
  confirmedByStaff: boolean;
}

export async function getActiveCustomerSession(): Promise<ActiveCustomerSession | null> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const raw =
    cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value ??
    headerStore.get('x-tabletap-session');

  const sessionId = verifySignedCustomerSession(raw);
  if (!sessionId) return null;

  const admin = createSupabaseAdminClient();
  const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

  const { data: session, error } = await admin
    .from('table_sessions')
    .select('id, cafe_id, table_id, blocked, ended_at, last_seen_at, confirmed_by_staff')
    .eq('id', sessionId)
    .is('ended_at', null)
    .eq('blocked', false)
    .gte('last_seen_at', threeHoursAgo)
    .single();

  if (error || !session) return null;

  const { data: table } = await admin
    .from('tables')
    .select('label, slug, active')
    .eq('id', session.table_id)
    .eq('active', true)
    .single();

  if (!table) return null;

  // Touch last_seen_at
  await admin
    .from('table_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', session.id);

  return {
    sessionId: session.id as string,
    cafeId: session.cafe_id as string,
    tableId: session.table_id as string,
    tableLabel: table.label as string,
    tableSlug: table.slug as string,
    confirmedByStaff: session.confirmed_by_staff as boolean,
  };
}
