'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PrototypeOrder } from '@/lib/prototype/store';

export default function KitchenDashboardPage() {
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
    action: 'ACCEPT' | 'READY' | 'SERVED',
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

  const activeOrders = orders.filter((o) => o.status !== 'SERVED');
  const servedOrders = orders.filter((o) => o.status === 'SERVED');

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Kitchen Dashboard</h1>
            <p className="text-xs text-ink-muted">
              Enter preparation time and accept incoming table orders
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-ink hover:bg-border/40"
            >
              QR Code Page
            </Link>
            <Link
              href="/menu"
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90"
            >
              Customer Menu
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {activeOrders.length === 0 ? (
          <div className="rounded-card border border-dashed border-border bg-surface p-10 text-center">
            <p className="font-display text-lg font-semibold text-ink">No active orders yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Scan the QR code on the home page or open{' '}
              <Link href="/menu" className="font-semibold text-accent underline">
                /menu
              </Link>{' '}
              to place a test order.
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
                            : order.status === 'ACCEPTED'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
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
                          Mark Ready
                        </button>
                      </div>
                    )}

                    {order.status === 'READY' && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-emerald-700">
                          Ready for Table {order.tableNumber}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(order.id, 'SERVED')}
                          className="min-h-[40px] rounded-xl border border-border bg-surface-muted px-4 py-2 text-xs font-semibold text-ink hover:bg-border/40 disabled:opacity-50"
                        >
                          Mark Served
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {servedOrders.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Served Orders ({servedOrders.length})
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {servedOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-xs text-ink-muted"
                >
                  <span>
                    <strong className="text-ink">Table {order.tableNumber}</strong> • Order #
                    {order.orderNumber}
                  </span>
                  <span>{order.items.reduce((sum, i) => sum + i.quantity, 0)} items • Served</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
