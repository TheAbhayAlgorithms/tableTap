import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getActiveCustomerSession } from '@/lib/auth/customer';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const cafeSlugParam = url.searchParams.get('cafeSlug');
  const session = await getActiveCustomerSession();

  const admin = createSupabaseAdminClient();
  let cafeQuery = admin
    .from('cafes')
    .select('id, name, slug, logo_url, theme, currency, tax_pct, service_pct, settings');

  if (session) {
    cafeQuery = cafeQuery.eq('id', session.cafeId);
  } else {
    cafeQuery = cafeQuery.eq('slug', cafeSlugParam ?? 'brew-and-bite');
  }

  const { data: cafe, error: cafeErr } = await cafeQuery.single();
  if (cafeErr || !cafe) {
    return NextResponse.json({ error: 'Cafe not found' }, { status: 404 });
  }

  const [{ data: categories }, { data: items }, { data: modGroups }, { data: modOptions }] =
    await Promise.all([
      admin
        .from('categories')
        .select('id, name, sort_order, available_from, available_to')
        .eq('cafe_id', cafe.id)
        .order('sort_order', { ascending: true }),
      admin
        .from('menu_items')
        .select(
          'id, category_id, name, description, price_minor, image_url, diet_type, tags, is_available, prep_minutes, station, sort_order',
        )
        .eq('cafe_id', cafe.id)
        .order('sort_order', { ascending: true }),
      admin
        .from('modifier_groups')
        .select('id, item_id, name, min_select, max_select')
        .eq('cafe_id', cafe.id),
      admin
        .from('modifier_options')
        .select('id, group_id, name, price_delta_minor, is_available')
        .eq('cafe_id', cafe.id),
    ]);

  return NextResponse.json(
    {
      cafe: {
        id: cafe.id,
        name: cafe.name,
        slug: cafe.slug,
        logoUrl: cafe.logo_url,
        theme: cafe.theme,
        currency: cafe.currency,
        taxPct: Number(cafe.tax_pct),
        servicePct: Number(cafe.service_pct),
      },
      categories: categories ?? [],
      items: items ?? [],
      modifierGroups: modGroups ?? [],
      modifierOptions: modOptions ?? [],
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
      },
    },
  );
}
