import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run demo seed in NODE_ENV=production.');
  process.exit(1);
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY is required to run seed.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function ensureDishSvg(slug: string, title: string, accent: string): string {
  const dir = path.resolve(process.cwd(), 'apps/web/public/demo-dishes');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${slug}.svg`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#faf7f2"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="480" height="320" rx="24" fill="url(#g)"/>
  <circle cx="240" cy="135" r="54" fill="#ffffff" fill-opacity="0.72"/>
  <text x="240" y="245" text-anchor="middle" font-family="Georgia, serif" font-size="24" fill="#1f1a17">${title.replace(/&/g, '&amp;')}</text>
</svg>`;
  fs.writeFileSync(filePath, svg, 'utf8');
  return `/demo-dishes/${slug}.svg`;
}

async function upsertDemoUser(email: string, password: string): Promise<string> {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;
  const existing = listData.users.find((u) => u.email === email);
  if (existing) return existing.id;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return data.user.id;
}

async function main(): Promise<void> {
  console.log('Seeding Brew & Bite Demo Cafe...');

  // 1. Upsert Cafe
  const { data: cafe, error: cafeErr } = await supabase
    .from('cafes')
    .upsert(
      {
        name: 'Brew & Bite Demo Cafe',
        slug: 'brew-and-bite',
        currency: 'INR',
        tax_pct: 5.0,
        service_pct: 0.0,
        theme: { accent: '#9a3412' },
      },
      { onConflict: 'slug' },
    )
    .select()
    .single();
  if (cafeErr) throw cafeErr;

  // 2. Demo Staff (owner@demo.test & kitchen@demo.test with PIN 1234)
  const ownerId = await upsertDemoUser('owner@demo.test', 'DemoOwner!123');
  const kitchenId = await upsertDemoUser('kitchen@demo.test', 'DemoKitchen!123');
  const pinHash = sha256('1234');

  const { error: staffErr } = await supabase.from('staff_profiles').upsert(
    [
      {
        id: ownerId,
        cafe_id: cafe.id,
        role: 'owner',
        display_name: 'Cafe Owner (Demo)',
        pin_hash: pinHash,
        active: true,
      },
      {
        id: kitchenId,
        cafe_id: cafe.id,
        role: 'kitchen',
        display_name: 'Head Chef (Demo)',
        pin_hash: pinHash,
        active: true,
      },
    ],
    { onConflict: 'id' },
  );
  if (staffErr) throw staffErr;

  // 3. 8 Tables (T1-T6 Indoor, P1-P2 Patio)
  const tableSpecs = [
    ...['T1', 'T2', 'T3', 'T4', 'T5', 'T6'].map((label) => ({
      label,
      zone: 'Indoor' as const,
      capacity: 4,
    })),
    ...['P1', 'P2'].map((label) => ({
      label,
      zone: 'Patio' as const,
      capacity: 4,
    })),
  ];

  const devTokens: Array<{ label: string; slug: string; token: string }> = [];

  for (const spec of tableSpecs) {
    const slug = spec.label.toLowerCase();
    // Deterministic dev token for repeatable local testing; rotatable via Admin
    const rawToken = `demo-${slug}-${sha256(`${cafe.id}:${slug}`).slice(0, 16)}`;
    devTokens.push({ label: spec.label, slug, token: rawToken });

    const { error: tblErr } = await supabase.from('tables').upsert(
      {
        cafe_id: cafe.id,
        label: spec.label,
        slug,
        zone: spec.zone,
        capacity: spec.capacity,
        qr_secret_hash: sha256(rawToken),
        active: true,
      },
      { onConflict: 'cafe_id,slug' },
    );
    if (tblErr) throw tblErr;
  }

  const outQrDir = path.resolve(process.cwd(), 'out/qr');
  fs.mkdirSync(outQrDir, { recursive: true });
  fs.writeFileSync(
    path.join(outQrDir, 'demo-tokens.json'),
    JSON.stringify(devTokens, null, 2),
    'utf8',
  );

  // 4. Categories & ~30 Dishes in INR (paise)
  await supabase.from('categories').delete().eq('cafe_id', cafe.id);

  const catalog: Array<{
    name: string;
    accent: string;
    station: 'Bar' | 'Kitchen' | 'Bakery';
    items: Array<{
      name: string;
      priceInr: number;
      diet: 'veg' | 'non_veg' | 'egg';
      prep: number;
      available?: boolean;
      tags?: string[];
      hasCoffeeModifiers?: boolean;
    }>;
  }> = [
    {
      name: 'Hot Coffee',
      accent: '#fde68a',
      station: 'Bar',
      items: [
        { name: 'Espresso', priceInr: 150, diet: 'veg', prep: 5, hasCoffeeModifiers: true },
        { name: 'Americano', priceInr: 170, diet: 'veg', prep: 5, hasCoffeeModifiers: true },
        { name: 'Cappuccino', priceInr: 210, diet: 'veg', prep: 6, hasCoffeeModifiers: true },
        { name: 'Latte', priceInr: 220, diet: 'veg', prep: 6, hasCoffeeModifiers: true },
        { name: 'Filter Coffee', priceInr: 140, diet: 'veg', prep: 5, hasCoffeeModifiers: true },
      ],
    },
    {
      name: 'Cold Drinks',
      accent: '#bae6fd',
      station: 'Bar',
      items: [
        { name: 'Cold Coffee', priceInr: 210, diet: 'veg', prep: 6 },
        { name: 'Iced Tea', priceInr: 160, diet: 'veg', prep: 4 },
        { name: 'Mango Smoothie', priceInr: 240, diet: 'veg', prep: 7 },
        { name: 'Fresh Lime Soda', priceInr: 130, diet: 'veg', prep: 4, tags: ['vegan', 'gluten-free'] },
      ],
    },
    {
      name: 'Breakfast',
      accent: '#fed7aa',
      station: 'Kitchen',
      items: [
        { name: 'Masala Omelette', priceInr: 180, diet: 'egg', prep: 10 },
        { name: 'Poha', priceInr: 140, diet: 'veg', prep: 8, tags: ['vegan'] },
        { name: 'Avocado Toast', priceInr: 290, diet: 'veg', prep: 10, available: false },
        { name: 'Pancakes', priceInr: 250, diet: 'egg', prep: 12 },
      ],
    },
    {
      name: 'Sandwiches & Burgers',
      accent: '#bbf7d0',
      station: 'Kitchen',
      items: [
        { name: 'Grilled Veg Sandwich', priceInr: 210, diet: 'veg', prep: 12 },
        { name: 'Club Sandwich', priceInr: 270, diet: 'non_veg', prep: 14 },
        { name: 'Chicken Burger', priceInr: 290, diet: 'non_veg', prep: 15 },
        { name: 'Paneer Tikka Wrap', priceInr: 240, diet: 'veg', prep: 12 },
      ],
    },
    {
      name: 'Pizza & Pasta',
      accent: '#fecaca',
      station: 'Kitchen',
      items: [
        { name: 'Margherita', priceInr: 320, diet: 'veg', prep: 16 },
        { name: 'Farmhouse Pizza', priceInr: 390, diet: 'veg', prep: 18 },
        { name: 'Alfredo Pasta', priceInr: 340, diet: 'veg', prep: 15 },
        { name: 'Arrabbiata Pasta', priceInr: 320, diet: 'veg', prep: 15, tags: ['spicy'] },
      ],
    },
    {
      name: 'Snacks',
      accent: '#fef08a',
      station: 'Kitchen',
      items: [
        { name: 'French Fries', priceInr: 150, diet: 'veg', prep: 8, tags: ['vegan'] },
        { name: 'Garlic Bread', priceInr: 170, diet: 'veg', prep: 8 },
        { name: 'Nachos', priceInr: 220, diet: 'veg', prep: 9, tags: ['gluten-free'] },
        { name: 'Paneer Tikka', priceInr: 280, diet: 'veg', prep: 14, tags: ['gluten-free'] },
      ],
    },
    {
      name: 'Desserts',
      accent: '#e9d5ff',
      station: 'Bakery',
      items: [
        { name: 'Brownie with Ice Cream', priceInr: 230, diet: 'egg', prep: 6 },
        { name: 'Cheesecake', priceInr: 260, diet: 'veg', prep: 4 },
        { name: 'Tiramisu', priceInr: 280, diet: 'egg', prep: 4, available: false },
      ],
    },
    {
      name: 'Bakery',
      accent: '#fde68a',
      station: 'Bakery',
      items: [
        { name: 'Croissant', priceInr: 150, diet: 'veg', prep: 4 },
        { name: 'Blueberry Muffin', priceInr: 160, diet: 'veg', prep: 4 },
      ],
    },
  ];

  for (let cIdx = 0; cIdx < catalog.length; cIdx++) {
    const catSpec = catalog[cIdx]!;
    const { data: cat, error: catErr } = await supabase
      .from('categories')
      .insert({
        cafe_id: cafe.id,
        name: catSpec.name,
        sort_order: cIdx,
      })
      .select()
      .single();
    if (catErr) throw catErr;

    for (let iIdx = 0; iIdx < catSpec.items.length; iIdx++) {
      const itemSpec = catSpec.items[iIdx]!;
      const imageUrl = ensureDishSvg(slugify(itemSpec.name), itemSpec.name, catSpec.accent);

      const { data: item, error: itemErr } = await supabase
        .from('menu_items')
        .insert({
          cafe_id: cafe.id,
          category_id: cat.id,
          name: itemSpec.name,
          description: `Freshly prepared ${itemSpec.name.toLowerCase()} at Brew & Bite.`,
          price_minor: itemSpec.priceInr * 100,
          image_url: imageUrl,
          diet_type: itemSpec.diet,
          tags: itemSpec.tags ?? [],
          is_available: itemSpec.available ?? true,
          prep_minutes: itemSpec.prep,
          station: catSpec.station,
          sort_order: iIdx,
        })
        .select()
        .single();
      if (itemErr) throw itemErr;

      if (itemSpec.hasCoffeeModifiers) {
        const { data: sizeGroup, error: sgErr } = await supabase
          .from('modifier_groups')
          .insert({ cafe_id: cafe.id, item_id: item.id, name: 'Size', min_select: 1, max_select: 1 })
          .select()
          .single();
        if (sgErr) throw sgErr;
        await supabase.from('modifier_options').insert([
          { cafe_id: cafe.id, group_id: sizeGroup.id, name: 'Regular', price_delta_minor: 0 },
          { cafe_id: cafe.id, group_id: sizeGroup.id, name: 'Large', price_delta_minor: 4000 },
        ]);

        const { data: milkGroup, error: mgErr } = await supabase
          .from('modifier_groups')
          .insert({ cafe_id: cafe.id, item_id: item.id, name: 'Milk', min_select: 1, max_select: 1 })
          .select()
          .single();
        if (mgErr) throw mgErr;
        await supabase.from('modifier_options').insert([
          { cafe_id: cafe.id, group_id: milkGroup.id, name: 'Dairy', price_delta_minor: 0 },
          { cafe_id: cafe.id, group_id: milkGroup.id, name: 'Oat Milk', price_delta_minor: 5000 },
          { cafe_id: cafe.id, group_id: milkGroup.id, name: 'Almond Milk', price_delta_minor: 5000 },
        ]);

        const { data: shotGroup, error: shErr } = await supabase
          .from('modifier_groups')
          .insert({ cafe_id: cafe.id, item_id: item.id, name: 'Add-ons', min_select: 0, max_select: 1 })
          .select()
          .single();
        if (shErr) throw shErr;
        await supabase.from('modifier_options').insert([
          { cafe_id: cafe.id, group_id: shotGroup.id, name: 'Extra Espresso Shot', price_delta_minor: 4500 },
        ]);
      }
    }
  }

  console.log('Seed complete: Brew & Bite Demo Cafe (8 tables, 30 dishes, 2 out of stock).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
