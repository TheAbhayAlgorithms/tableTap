'use client';

import { useState } from 'react';
import { formatMinorCurrency } from '@tabletap/core';

export interface AdminCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface AdminMenuItem {
  id: string;
  category_id: string;
  name: string;
  price_minor: number;
  diet_type: 'veg' | 'non_veg' | 'egg';
  is_available: boolean;
  prep_minutes: number;
  station: 'Bar' | 'Kitchen' | 'Bakery';
}

export function MenuManager({
  categories,
  initialItems,
}: {
  categories: AdminCategory[];
  initialItems: AdminMenuItem[];
}) {
  const [items, setItems] = useState<AdminMenuItem[]>(initialItems);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [priceInr, setPriceInr] = useState('190');
  const [dietType, setDietType] = useState<'veg' | 'non_veg' | 'egg'>('veg');
  const [station, setStation] = useState<'Bar' | 'Kitchen' | 'Bakery'>('Kitchen');
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedPrice = Math.round(Number(priceInr) * 100);
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
      setError('Invalid price');
      return;
    }
    const res = await fetch('/api/admin/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId,
        name,
        priceMinor: parsedPrice,
        dietType,
        station,
      }),
    });
    const data = (await res.json()) as { error?: string; item?: AdminMenuItem };
    if (!res.ok || !data.item) {
      setError(data.error ?? 'Failed to add dish');
      return;
    }
    setItems((prev) => [...prev, data.item!]);
    setName('');
  }

  async function toggleAvailability(item: AdminMenuItem) {
    const res = await fetch(`/api/admin/menu/items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_available: !item.is_available }),
    });
    const data = (await res.json()) as { item?: AdminMenuItem };
    if (res.ok && data.item) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, is_available: data.item!.is_available } : i)),
      );
    }
  }

  const catName = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-card border border-border bg-surface p-5 shadow-sm"
      >
        <h3 className="font-display text-lg font-semibold text-ink">Add Dish</h3>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            placeholder="Dish name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="1"
            placeholder="Price (INR)"
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <select
            value={dietType}
            onChange={(e) => setDietType(e.target.value as 'veg' | 'non_veg' | 'egg')}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          >
            <option value="veg">Veg</option>
            <option value="egg">Egg</option>
            <option value="non_veg">Non-Veg</option>
          </select>
          <select
            value={station}
            onChange={(e) => setStation(e.target.value as 'Bar' | 'Kitchen' | 'Bakery')}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          >
            <option value="Kitchen">Kitchen</option>
            <option value="Bar">Bar</option>
            <option value="Bakery">Bakery</option>
          </select>
        </div>
        <button
          type="submit"
          className="mt-4 min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink"
        >
          Add Dish
        </button>
      </form>

      <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-xs uppercase text-ink-muted">
            <tr>
              <th className="px-4 py-3">Dish</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Station</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Availability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-ink">{item.name}</td>
                <td className="px-4 py-3 text-ink-muted">{catName.get(item.category_id) ?? '—'}</td>
                <td className="px-4 py-3 text-ink-muted">{item.station}</td>
                <td className="px-4 py-3 font-medium text-ink">
                  {formatMinorCurrency(item.price_minor, 'INR', 'en-IN')}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleAvailability(item)}
                    className={`min-h-[44px] rounded-full px-3 text-xs font-semibold ${
                      item.is_available
                        ? 'bg-green-100 text-green-900'
                        : 'bg-red-100 text-red-900'
                    }`}
                  >
                    {item.is_available ? 'Available' : 'Out of stock'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
