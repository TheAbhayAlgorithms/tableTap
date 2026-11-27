import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { SettingsForm } from '@/components/admin/SettingsForm';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminSettingsPage() {
  const session = await getStaffSession();
  if (!session) redirect('/admin/login');
  if (session.role !== 'owner' && session.role !== 'manager') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-6">
        <Link href="/kitchen" className="rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink">
          Access Denied (403) — Back to Kitchen
        </Link>
      </main>
    );
  }

  const client = createSupabaseUserClient(session.accessToken);
  const { data: cafe } = await client
    .from('cafes')
    .select('name, tax_pct, service_pct, theme, settings')
    .eq('id', session.cafeId)
    .single();

  const settings = (cafe?.settings ?? {}) as {
    occupancy_gate?: 'open' | 'confirm' | 'code';
    response_timeout_minutes?: number;
    retention_days?: number;
  };
  const theme = (cafe?.theme ?? {}) as { accent?: string };

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Cafe Settings</h2>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        Configure taxes, theme contrast, occupancy gate, and data retention.
      </p>
      <SettingsForm
        initial={{
          name: (cafe?.name as string) ?? 'Brew & Bite Demo Cafe',
          taxPct: Number(cafe?.tax_pct ?? 5),
          servicePct: Number(cafe?.service_pct ?? 0),
          accentHex: theme.accent ?? '#9a3412',
          occupancyGate: settings.occupancy_gate ?? 'confirm',
          responseTimeoutMinutes: settings.response_timeout_minutes ?? 3,
          retentionDays: settings.retention_days ?? 90,
        }}
      />
    </AdminShell>
  );
}
