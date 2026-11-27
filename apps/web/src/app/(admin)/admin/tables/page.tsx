import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { TablesManager, type AdminTableRow } from '@/components/admin/TablesManager';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminTablesPage() {
  const session = await getStaffSession();
  if (!session) redirect('/admin/login');

  if (session.role !== 'owner' && session.role !== 'manager') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="max-w-md rounded-card border border-border bg-surface p-6 text-center">
          <h1 className="font-display text-2xl font-semibold text-ink">Access Denied (403)</h1>
          <Link
            href="/kitchen"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink"
          >
            Back to Kitchen
          </Link>
        </div>
      </main>
    );
  }

  const client = createSupabaseUserClient(session.accessToken);
  const [{ data: tables }, { data: activeSessions }] = await Promise.all([
    client
      .from('tables')
      .select('id, label, slug, zone, capacity, qr_version, active, needs_attention')
      .eq('cafe_id', session.cafeId)
      .order('label', { ascending: true }),
    client
      .from('table_sessions')
      .select('table_id')
      .eq('cafe_id', session.cafeId)
      .is('ended_at', null)
      .eq('blocked', false),
  ]);

  const occupiedIds = new Set((activeSessions ?? []).map((s) => s.table_id as string));
  const enriched: AdminTableRow[] = (tables ?? []).map((t) => ({
    id: t.id as string,
    label: t.label as string,
    slug: t.slug as string,
    zone: t.zone as 'Indoor' | 'Patio' | 'Counter',
    capacity: t.capacity as number,
    qr_version: t.qr_version as number,
    active: t.active as boolean,
    needs_attention: t.needs_attention as boolean,
    status: t.needs_attention
      ? 'Needs attention'
      : occupiedIds.has(t.id as string)
        ? 'Occupied'
        : 'Free',
  }));

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Tables &amp; QR Codes</h2>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        Manage cafe tables, monitor occupancy, and rotate QR tokens (rotating invalidates old prints).
      </p>
      <TablesManager initialTables={enriched} />
    </AdminShell>
  );
}
