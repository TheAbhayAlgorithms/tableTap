import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminOverviewPage() {
  const session = await getStaffSession();
  if (!session) {
    redirect('/admin/login');
  }

  if (session.role !== 'owner' && session.role !== 'manager') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="max-w-md rounded-card border border-border bg-surface p-6 text-center shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-ink">Access Denied (403)</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Your role (<span className="font-semibold">{session.role}</span>) does not have
            permission to open the Admin Console.
          </p>
          <Link
            href="/kitchen"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink"
          >
            Go to Kitchen Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const client = createSupabaseUserClient(session.accessToken);
  const [{ count: tableCount }, { count: dishCount }, { count: staffCount }] = await Promise.all([
    client.from('tables').select('*', { count: 'exact', head: true }).eq('cafe_id', session.cafeId),
    client
      .from('menu_items')
      .select('*', { count: 'exact', head: true })
      .eq('cafe_id', session.cafeId),
    client
      .from('staff_profiles')
      .select('*', { count: 'exact', head: true })
      .eq('cafe_id', session.cafeId),
  ]);

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Cafe Overview</h2>
      <p className="mt-1 text-sm text-ink-muted">Brew &amp; Bite Demo Cafe — Admin Console</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Tables</p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink">{tableCount ?? 0}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Menu Dishes</p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink">{dishCount ?? 0}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Staff Profiles
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink">{staffCount ?? 0}</p>
        </div>
      </div>
    </AdminShell>
  );
}
