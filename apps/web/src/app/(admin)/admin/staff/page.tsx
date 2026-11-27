import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStaffSession } from '@/lib/auth/staff';
import { AdminShell } from '@/components/admin/AdminShell';
import { StaffManager, type StaffRow } from '@/components/admin/StaffManager';
import { createSupabaseUserClient } from '@/lib/supabase/server';

export default async function AdminStaffPage() {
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
  const { data: staff } = await client
    .from('staff_profiles')
    .select('id, role, display_name, active, created_at')
    .eq('cafe_id', session.cafeId)
    .order('created_at', { ascending: true });

  return (
    <AdminShell displayName={session.displayName} role={session.role}>
      <h2 className="font-display text-2xl font-semibold text-ink">Staff &amp; Roles</h2>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        Invite staff by email, assign roles, and set optional 4–6 digit KDS PINs.
      </p>
      <StaffManager initialStaff={(staff ?? []) as StaffRow[]} currentUserId={session.userId} />
    </AdminShell>
  );
}
