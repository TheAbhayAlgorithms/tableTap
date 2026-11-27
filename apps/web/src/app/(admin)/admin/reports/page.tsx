import { redirect } from 'next/navigation';
import Link from 'next/link';
import { formatMinorCurrency } from '@tabletap/core';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminReportsPage() {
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
  const [{ data: orders }, { data: items }, { data: feedback }] = await Promise.all([
    client
      .from('orders')
      .select('id, status, is_delayed, total_minor, placed_at, accepted_at')
      .eq('cafe_id', session.cafeId),
    client
      .from('order_items')
      .select('name_snapshot, qty')
      .eq('cafe_id', session.cafeId),
    client
      .from('feedback')
      .select('rating')
      .eq('cafe_id', session.cafeId),
  ]);

  const allOrders = orders ?? [];
  const totalOrders = allOrders.length;
  const revenueMinor = allOrders
    .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER')
    .reduce((sum, o) => sum + ((o.total_minor as number) ?? 0), 0);
  const rejectedCount = allOrders.filter((o) => o.status === 'REJECTED').length;
  const delayedCount = allOrders.filter((o) => Boolean(o.is_delayed)).length;

  const dishCounts = new Map<string, number>();
  for (const row of items ?? []) {
    const name = row.name_snapshot as string;
    dishCounts.set(name, (dishCounts.get(name) ?? 0) + ((row.qty as number) ?? 1));
  }
  const topDishes = [...dishCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxDishQty = Math.max(1, topDishes[0]?.[1] ?? 1);

  const ratings = (feedback ?? []).map((f) => f.rating as number);
  const avgRating =
    ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '—';

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">Reports &amp; Feedback</h2>
          <p className="mt-1 text-sm text-ink-muted">Zero-PII operational metrics &amp; CSV export.</p>
        </div>
        <a
          href="/api/admin/reports/csv"
          className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          Export CSV
        </a>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs uppercase text-ink-muted">Total Orders</p>
          <p className="mt-2 font-display text-3xl font-semibold">{totalOrders}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs uppercase text-ink-muted">Revenue</p>
          <p className="mt-2 font-display text-3xl font-semibold">
            {formatMinorCurrency(revenueMinor, 'INR')}
          </p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs uppercase text-ink-muted">Delay / Reject</p>
          <p className="mt-2 font-display text-2xl font-semibold">
            {delayedCount} / {rejectedCount}
          </p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs uppercase text-ink-muted">Avg Feedback</p>
          <p className="mt-2 font-display text-3xl font-semibold">
            {avgRating} ({ratings.length})
          </p>
        </div>
      </div>

      <section className="mt-6 rounded-card border border-border bg-surface p-5">
        <h3 className="font-display text-lg font-semibold text-ink">Top Dishes</h3>
        <div className="mt-4 space-y-3">
          {topDishes.map(([name, qty]) => (
            <div key={name} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-ink">{name}</span>
                <span className="font-semibold text-ink-muted">{qty}</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.round((qty / maxDishQty) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
