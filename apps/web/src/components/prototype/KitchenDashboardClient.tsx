'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PrototypeOrder } from '@/lib/prototype/store';

export function KitchenDashboardClient() {
  const [orders, setOrders] = useState<PrototypeOrder[]>([]);
  const [etaInputs, setEtaInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadOrders() {
    try {
      const res = await fetch('/api/prototype/orders', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } catch {
      // Ignore transient polling errors
    }
  }

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 2000);
    return () => clearInterval(timer);
  }, []);

  async function handleAction(
    orderId: string,
    action: 'ACCEPT' | 'READY',
    estimatedMinutes?: number,
  ) {
    setError(null);
    setBusyId(orderId);
    try {
      const res = await fetch('/api/prototype/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, action, estimatedMinutes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to update order');
      } else {
        await loadOrders();
      }
    } catch {
      setError('Network error while updating order');
    } finally {
      setBusyId(null);
    }
  }

  const activeOrders = orders.filter((o) => o.status === 'PENDING' || o.status === 'ACCEPTED');

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Kitchen Dashboard</h1>
            <p className="text-xs text-ink-muted">
              Enter preparation time and accept incoming table orders
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/api/prototype/qr"
              download="tabletap-menu-qr.png"
              className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-border/40"
            >
              Download Menu QR
            </a>
            <Link
              href="/menu"
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90"
            >
              Customer Menu
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {activeOrders.length === 0 ? (
          <div className="rounded-card border border-dashed border-border bg-surface p-10 text-center">
            <p className="font-display text-lg font-semibold text-ink">No active orders yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Orders placed by scanning the QR code will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeOrders.map((order) => {
              const etaValue = etaInputs[order.id] ?? '15';
              const isBusy = busyId === order.id;

              return (
                <div
                  key={order.id}
                  className="flex flex-col justify-between rounded-card border border-border bg-surface p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-accent px-2.5 py-1 text-xs font-bold text-accent-ink">
                          Table {order.tableNumber}
                        </span>
                        <span className="text-xs font-semibold text-ink-muted">
                          Order #{order.orderNumber}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          order.status === 'PENDING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <ul className="mt-4 space-y-2 border-t border-border pt-3">
                      {order.items.map((item) => (
                        <li
                          key={item.itemId}
                          className="flex items-center justify-between text-sm text-ink"
                        >
                          <span className="font-medium">{item.name}</span>
                          <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-bold">
                            × {item.quantity}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 border-t border-border pt-4">
                    {order.status === 'PENDING' && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const mins = Number.parseInt(etaValue, 10);
                          if (!Number.isFinite(mins) || mins < 1) {
                            setError('Enter a valid time in minutes (at least 1).');
                            return;
                          }
                          handleAction(order.id, 'ACCEPT', mins);
                        }}
                        className="flex items-center gap-2"
                      >
                        <label className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2">
                          <span className="whitespace-nowrap text-xs font-semibold text-ink-muted">
                            Est. Mins
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={etaValue}
                            onChange={(e) =>
                              setEtaInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className="w-full bg-transparent text-sm font-semibold text-ink outline-none"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="min-h-[40px] rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : 'Accept Order'}
                        </button>
                      </form>
                    )}

                    {order.status === 'ACCEPTED' && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-ink-muted">
                          Accepted • Est. {order.estimatedMinutes} mins
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(order.id, 'READY')}
                          className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {isBusy ? 'Updating…' : 'Mark Ready (Delivered)'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <footer className="py-4 text-center">
        <Link
          href="/admin"
          className="inline-block rounded px-2 py-1 text-[11px] font-medium text-ink-muted/70 transition-colors hover:text-ink"
        >
          Admin
        </Link>
      </footer>
    </div>
  );
}
