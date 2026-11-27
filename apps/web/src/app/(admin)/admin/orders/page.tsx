import { redirect } from 'next/navigation';
import Link from 'next/link';
import { formatMinorCurrency } from '@tabletap/core';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminOrdersPage() {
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
  const { data: orders } = await client
    .from('orders')
    .select('id, order_no, status, total_minor, is_delayed, placed_at, tables ( label )')
    .eq('cafe_id', session.cafeId)
    .order('placed_at', { ascending: false })
    .limit(100);

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Orders</h2>
      <p className="mb-6 mt-1 text-sm text-ink-muted">Live and historical table orders.</p>

      <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-xs uppercase text-ink-muted">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Table</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Placed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(orders ?? []).map((o) => {
              const tbl = o.tables as unknown as { label: string } | null;
              return (
                <tr key={o.id as string}>
                  <td className="px-4 py-3 font-semibold text-ink">{o.order_no as string}</td>
                  <td className="px-4 py-3 text-ink-muted">{tbl?.label ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold">
                      {o.status as string}
                      {o.is_delayed ? ' (Delayed)' : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {formatMinorCurrency(o.total_minor as number, 'INR')}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    {new Date(o.placed_at as string).toLocaleString('en-IN')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
