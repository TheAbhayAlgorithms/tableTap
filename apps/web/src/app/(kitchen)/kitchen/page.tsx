import { redirect } from 'next/navigation';
import { requireStaffSession } from '@/lib/auth/staff';
import { PinLockGuard } from '@/components/kitchen/PinLockGuard';

export default async function KitchenBoardPage() {
  const session = await requireStaffSession(['owner', 'manager', 'kitchen', 'waiter']);
  if (!session) {
    redirect('/kitchen/login');
  }

  return (
    <PinLockGuard staffName={session.displayName} role={session.role}>
      <main className="mx-auto max-w-7xl p-5">
        <div className="grid gap-4 md:grid-cols-3">
          {(['New', 'In Progress', 'Ready'] as const).map((col) => (
            <section
              key={col}
              className="rounded-card border border-border bg-surface p-4"
            >
              <h2 className="text-lg font-semibold">{col}</h2>
              <p className="mt-2 text-base text-ink-muted">
                Live KDS order cards and state-machine actions will populate here in Phase 5.
              </p>
            </section>
          ))}
        </div>
      </main>
    </PinLockGuard>
  );
}
