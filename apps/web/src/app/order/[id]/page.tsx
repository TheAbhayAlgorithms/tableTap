'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { PrototypeOrder } from '@/lib/prototype/store';

export default function OrderStatusPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<PrototypeOrder | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    async function fetchOrder() {
      try {
        const res = await fetch(`/api/prototype/orders?id=${encodeURIComponent(orderId)}`, {
          cache: 'no-store',
        });
        if (res.status === 404) {
          if (active) setNotFound(true);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.order) {
          setOrder(data.order);
          setNotFound(false);
        }
      } catch {
        // Ignore transient network errors while polling
      }
    }

    fetchOrder();
    const timer = setInterval(fetchOrder, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [orderId]);

  if (notFound) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-5 py-12">
        <div className="rounded-card border border-border bg-surface p-6 text-center shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-ink">Order Not Found</h1>
          <p className="mt-2 text-sm text-ink-muted">
            This order may have expired. You can place a new order from the menu.
          </p>
          <Link
            href="/menu"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink"
          >
            Back to Menu
          </Link>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-12">
        <div className="rounded-card border border-border bg-surface p-6 text-center text-sm text-ink-muted">
          Loading your order status…
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-4 py-8">
      <div className="rounded-card border border-border bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold text-ink">
            Order #{order.orderNumber}
          </span>
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            Table {order.tableNumber}
          </span>
        </div>

        <div className="mt-5 rounded-2xl border border-border bg-surface-muted p-5 text-center">
          {order.status === 'PENDING' && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Waiting for Kitchen
              </p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
                Order Sent to Kitchen
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                Estimated preparation time will appear here as soon as the kitchen accepts your
                order.
              </p>
            </>
          )}

          {order.status === 'ACCEPTED' && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Accepted by Kitchen
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
                Ready in ~{order.estimatedMinutes} mins
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                The kitchen is preparing your food for Table {order.tableNumber}.
              </p>
            </>
          )}

          {order.status === 'READY' && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Ready
              </p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
                Your Order is Ready!
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                On its way to Table {order.tableNumber}.
              </p>
            </>
          )}

          {order.status === 'SERVED' && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Completed
              </p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
                Order Served — Enjoy!
              </h1>
            </>
          )}
        </div>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Items Ordered
          </h2>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-surface">
            {order.items.map((item) => (
              <li key={item.itemId} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-medium text-ink">{item.name}</span>
                <span className="rounded-md bg-surface-muted px-2.5 py-0.5 text-xs font-semibold text-ink">
                  × {item.quantity}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/menu"
            className="inline-flex min-h-[42px] items-center rounded-xl border border-border bg-surface-muted px-4 py-2 text-xs font-semibold text-ink hover:bg-border/40"
          >
            ← Order More Items
          </Link>
          <Link
            href="/kitchen"
            className="text-xs font-semibold text-accent underline-offset-4 hover:underline"
          >
            Open Kitchen Dashboard →
          </Link>
        </div>
      </div>
    </main>
  );
}
