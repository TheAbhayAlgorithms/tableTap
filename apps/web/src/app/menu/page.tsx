'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  PROTOTYPE_CATEGORIES,
  PROTOTYPE_MENU_ITEMS,
  type PrototypeMenuItem,
} from '@/lib/prototype/menu';
import type { PrototypeOrder } from '@/lib/prototype/store';

const ACTIVE_ORDER_KEY = 'tabletap_active_order';

export default function MenuPage() {
  const router = useRouter();
  const [menuItems, setMenuItems] = useState<PrototypeMenuItem[]>(PROTOTYPE_MENU_ITEMS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [tableNumber, setTableNumber] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<PrototypeOrder | null>(null);

  useEffect(() => {
    let mounted = true;
    try {
      const raw = localStorage.getItem(ACTIVE_ORDER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PrototypeOrder;
        if (parsed?.id && (parsed.status === 'PENDING' || parsed.status === 'ACCEPTED')) {
          setActiveOrder(parsed);
        } else {
          localStorage.removeItem(ACTIVE_ORDER_KEY);
        }
      }
    } catch {
      // Ignore storage errors
    }

    async function refreshActiveOrder() {
      let currentId: string | null = null;
      try {
        const raw = localStorage.getItem(ACTIVE_ORDER_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PrototypeOrder;
          currentId = parsed?.id ?? null;
        }
      } catch {
        return;
      }
      if (!currentId) return;

      try {
        const res = await fetch(`/api/prototype/orders?id=${encodeURIComponent(currentId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        const latest = data.order as PrototypeOrder | undefined;
        if (!latest || !mounted) return;

        if (latest.status === 'READY' || latest.status === 'SERVED') {
          localStorage.removeItem(ACTIVE_ORDER_KEY);
          setActiveOrder(null);
        } else {
          localStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(latest));
          setActiveOrder(latest);
        }
      } catch {
        // Ignore transient network errors
      }
    }

    async function refreshMenu() {
      try {
        const res = await fetch('/api/prototype/menu', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.items)) {
          setMenuItems(data.items);
        }
      } catch {
        // Ignore transient network errors
      }
    }

    refreshMenu();
    refreshActiveOrder();
    const orderTimer = setInterval(refreshActiveOrder, 2000);
    const menuTimer = setInterval(refreshMenu, 4000);
    return () => {
      mounted = false;
      clearInterval(orderTimer);
      clearInterval(menuTimer);
    };
  }, []);

  const visibleItems = useMemo(() => {
    if (selectedCategory === 'All') return menuItems;
    return menuItems.filter((item) => item.category === selectedCategory);
  }, [selectedCategory, menuItems]);

  const cartEntries = useMemo(() => {
    return Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
  }, [quantities]);

  const totalItems = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartEntries],
  );

  function updateQty(itemId: string, delta: number) {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[itemId] ?? 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedTable = tableNumber.trim();
    if (!trimmedTable) {
      setError('Please enter your table number before placing the order.');
      return;
    }
    if (cartEntries.length === 0) {
      setError('Please add at least one food item to your order.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/prototype/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: trimmedTable,
          items: cartEntries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not place order');
        setSubmitting(false);
        return;
      }
      try {
        localStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(data.order));
      } catch {
        // Ignore storage errors
      }
      router.push(`/order/${data.order.id}`);
    } catch {
      setError('Network error. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg pb-36">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="font-display text-xl font-semibold text-ink">TableTap Menu</h1>
            <p className="text-xs text-ink-muted">Select items and enter your table number</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/" className="text-accent hover:underline">
              Kitchen
            </Link>
          </div>
        </div>

        <div className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 pb-3">
          {PROTOTYPE_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'border border-border bg-surface-muted text-ink-muted hover:text-ink'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5">
        {activeOrder && (
          <div className="mb-5 rounded-card border border-accent/40 bg-accent-soft p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                  Your Placed Order • Table {activeOrder.tableNumber}
                </p>
                <p className="mt-0.5 font-display text-base font-semibold text-ink">
                  {activeOrder.status === 'PENDING'
                    ? `Order #${activeOrder.orderNumber} — Waiting for kitchen time`
                    : `Order #${activeOrder.orderNumber} — Ready in ~${activeOrder.estimatedMinutes} mins`}
                </p>
              </div>
              <Link
                href={`/order/${activeOrder.id}`}
                className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90"
              >
                View Status →
              </Link>
            </div>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {activeOrder.items.map((item) => (
                <li
                  key={item.itemId}
                  className="rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-ink"
                >
                  {item.name} × {item.quantity}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3">
          {visibleItems.map((item) => {
            const qty = quantities[item.id] ?? 0;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 rounded-card border border-border bg-surface p-4 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-semibold text-ink">{item.name}</h2>
                    <span className="text-sm font-semibold text-ink">₹{item.price}</span>
                    {item.tag && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.description}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="min-h-[40px] rounded-xl border border-accent bg-accent-soft px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                    >
                      + Add
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-muted p-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name}`}
                        onClick={() => updateQty(item.id, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-sm font-bold text-ink shadow-sm hover:bg-border/40"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-sm font-semibold text-ink">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name}`}
                        onClick={() => updateQty(item.id, 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-accent-ink shadow-sm hover:opacity-90"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-4 shadow-lg backdrop-blur">
        <form onSubmit={handlePlaceOrder} className="mx-auto flex max-w-2xl flex-col gap-3">
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2">
              <span className="whitespace-nowrap text-xs font-semibold text-ink-muted">
                Table No.
              </span>
              <input
                type="text"
                inputMode="text"
                placeholder="e.g. 4 or T2"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                required
                className="w-full bg-transparent text-sm font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-muted"
              />
            </label>
            <button
              type="submit"
              disabled={submitting || totalItems === 0}
              className="min-h-[44px] rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? 'Sending to Kitchen…'
                : `Place Order (${totalItems} ${totalItems === 1 ? 'item' : 'items'})`}
            </button>
          </div>
        </form>
      </footer>
    </div>
  );
}
