import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import {
  CustomerMenuApp,
  type CustomerMenuCategory,
  type CustomerMenuItem,
  type CustomerModifierGroup,
  type CustomerModifierOption,
} from '@/components/customer/CustomerMenuApp';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export default async function CustomerTablePage({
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
    .select('id, cafe_id, label, slug, active, qr_secret_hash')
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

  const [{ data: cafe }, { data: categories }, { data: items }, { data: modGroups }, { data: modOpts }] =
    await Promise.all([
      admin
        .from('cafes')
        .select('id, name, currency, tax_pct, service_pct')
        .eq('id', table.cafe_id)
        .single(),
      admin
        .from('categories')
        .select('id, name, sort_order')
        .eq('cafe_id', table.cafe_id)
        .order('sort_order', { ascending: true }),
      admin
        .from('menu_items')
        .select(
          'id, category_id, name, description, price_minor, image_url, diet_type, tags, is_available, prep_minutes',
        )
        .eq('cafe_id', table.cafe_id)
        .order('sort_order', { ascending: true }),
      admin
        .from('modifier_groups')
        .select('id, item_id, name, min_select, max_select')
        .eq('cafe_id', table.cafe_id),
      admin
        .from('modifier_options')
        .select('id, group_id, name, price_delta_minor, is_available')
        .eq('cafe_id', table.cafe_id),
    ]);

  if (!cafe) {
    return null;
  }

  return (
    <CustomerMenuApp
      cafe={{
        id: cafe.id as string,
        name: cafe.name as string,
        currency: cafe.currency as string,
        taxPct: Number(cafe.tax_pct),
        servicePct: Number(cafe.service_pct),
      }}
      table={{ label: table.label as string, slug: table.slug as string }}
      qrToken={k}
      categories={(categories ?? []) as CustomerMenuCategory[]}
      items={(items ?? []) as CustomerMenuItem[]}
      modifierGroups={(modGroups ?? []) as CustomerModifierGroup[]}
      modifierOptions={(modOpts ?? []) as CustomerModifierOption[]}
    />
  );
}
