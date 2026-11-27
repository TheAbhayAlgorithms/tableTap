import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { MenuManager, type AdminCategory, type AdminMenuItem } from '@/components/admin/MenuManager';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminMenuPage() {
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
  const [{ data: categories }, { data: items }] = await Promise.all([
    client
      .from('categories')
      .select('id, name, sort_order')
      .eq('cafe_id', session.cafeId)
      .order('sort_order', { ascending: true }),
    client
      .from('menu_items')
      .select('id, category_id, name, price_minor, diet_type, is_available, prep_minutes, station')
      .eq('cafe_id', session.cafeId)
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Menu Management</h2>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        Add dishes, set INR prices, and toggle live availability across all customer devices.
      </p>
      <MenuManager
        categories={(categories ?? []) as AdminCategory[]}
        initialItems={(items ?? []) as AdminMenuItem[]}
      />
    </AdminShell>
  );
}
