import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export default async function CustomerTableScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ tableSlug: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { tableSlug } = await params;
  const { k } = await searchParams;

  if (!k) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-5">
        <div className="rounded-card border border-border bg-surface p-6 text-center shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-ink">Scan Table QR</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Please scan the QR code on your table to start ordering.
          </p>
        </div>
      </main>
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: table } = await admin
    .from('tables')
    .select('id, label, slug, active, qr_secret_hash')
    .eq('slug', tableSlug)
    .eq('active', true)
    .single();

  if (!table || table.qr_secret_hash !== sha256(k)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-5">
        <div className="rounded-card border border-red-300 bg-surface p-6 text-center shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-red-900">QR Code Expired</h1>
          <p className="mt-2 text-sm text-ink-muted">
            This table QR code is invalid or has been rotated. Please scan the current QR on your
            table.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="rounded-card border border-border bg-surface p-6 shadow-sm">
        <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
          Table {table.label}
        </span>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">
          Brew &amp; Bite Demo Cafe
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          QR verified for Table {table.label}. Full mobile menu, cart, and live tracking will be
          mounted here in Phase 4.
        </p>
      </div>
    </main>
  );
}
