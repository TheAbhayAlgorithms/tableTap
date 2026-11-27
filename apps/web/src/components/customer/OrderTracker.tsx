'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatMinorCurrency, type OrderStatus } from '@tabletap/core';
import { getSupabaseBrowserClient } from '@/lib/supabase/browser';

export interface TrackedOrder {
  id: string;
  order_no: string;
  status: OrderStatus;
  is_delayed: boolean;
  eta_minutes: number | null;
  eta_at: string | null;
  new_eta_at: string | null;
  delay_reason: string | null;
  reject_reason: string | null;
  total_minor: number;
  placed_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  served_at: string | null;
  is_own_order: boolean;
}

const STEPS: readonly OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

function formatClockTime(iso: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function OrderTracker({
  initialOrder,
  tableLabel,
  tableSlug,
  qrToken,
  currency,
  responseTimeoutMinutes = 3,
}: {
  initialOrder: TrackedOrder;
  tableLabel: string;
  tableSlug: string;
  qrToken?: string;
  currency: string;
  responseTimeoutMinutes?: number;
}) {
  const [order, setOrder] = useState<TrackedOrder>(initialOrder);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [reconnecting, setReconnecting] = useState(false);
  const [waiterCalled, setWaiterCalled] = useState(false);
  const [ratingSent, setRatingSent] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refetchOrder = useCallback(async () => {
    try {
      let fallback: string | null = null;
      try {
        fallback = window.localStorage.getItem(`tt_sess_${tableSlug}`);
      } catch {
        // ignore
      }
      const res = await fetch(`/api/orders/${order.id}`, {
        headers: fallback ? { 'x-tabletap-session': fallback } : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as { order?: TrackedOrder };
      if (data.order) {
        setOrder((prev) => {
          if (prev.status !== data.order!.status) {
            setToast(`Status updated: ${data.order!.status}`);
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              navigator.vibrate?.([150, 80, 150]);
            }
          }
          return data.order!;
        });
      }
      setReconnecting(false);
    } catch {
      setReconnecting(true);
    }
  }, [order.id, tableSlug]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    const fallbackPoll = setInterval(() => void refetchOrder(), 10_000);

    const handleOnline = () => {
      setReconnecting(false);
      void refetchOrder();
    };
    const handleOffline = () => setReconnecting(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      ?.channel(`order:${order.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${order.id}` },
        () => {
          void refetchOrder();
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setReconnecting(true);
        } else if (status === 'SUBSCRIBED') {
          setReconnecting(false);
        }
      });

    return () => {
      clearInterval(tick);
      clearInterval(fallbackPoll);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [order.id, refetchOrder]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const placedElapsedMin = (nowMs - new Date(order.placed_at).getTime()) / 60_000;
  const showStillWaiting = order.status === 'PLACED' && placedElapsedMin >= responseTimeoutMinutes;

  const activeEtaIso = order.is_delayed ? order.new_eta_at : order.eta_at;
  const remainingMin = activeEtaIso
    ? Math.max(0, Math.ceil((new Date(activeEtaIso).getTime() - nowMs) / 60_000))
    : null;

  const stepIndex = STEPS.indexOf(order.status);
  const backToMenuHref = qrToken ? `/t/${tableSlug}?k=${encodeURIComponent(qrToken)}` : `/t/${tableSlug}`;

  async function handleCallWaiter() {
    const res = await fetch(`/api/orders/${order.id}/call-waiter`, { method: 'POST' });
    if (res.ok) {
      setWaiterCalled(true);
      setToast('Waiter notified for Table ' + tableLabel);
    }
  }

  async function handleCancel() {
    const res = await fetch(`/api/orders/${order.id}/cancel`, { method: 'POST' });
    if (res.ok) {
      await refetchOrder();
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-bg px-4 py-6 text-ink">
      <div className="flex items-center justify-between">
        <Link
          href={backToMenuHref}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 text-xs font-semibold"
        >
          ← Back to Menu
        </Link>
        <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
          Table {tableLabel}
        </span>
      </div>

      {reconnecting && (
        <div
          role="status"
          className="mt-3 rounded-full bg-amber-100 px-3 py-1.5 text-center text-xs font-semibold text-amber-900"
        >
          Reconnecting…
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded-xl bg-ink px-4 py-2.5 text-center text-xs font-semibold text-white"
        >
          {toast}
        </div>
      )}

      {/* Hero Status Card */}
      <section className="mt-4 rounded-card border border-border bg-surface p-6 shadow-sm">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-2xl font-semibold">Order {order.order_no}</h1>
          <span className="text-sm font-semibold text-ink-muted">
            {formatMinorCurrency(order.total_minor, currency)}
          </span>
        </div>

        {/* Live Status Message */}
        <p aria-live="polite" className="mt-3 text-base font-medium text-ink">
          {order.status === 'PLACED' && 'Waiting for kitchen to accept your order…'}
          {order.status === 'ACCEPTED' && 'Kitchen accepted your order and is queuing it up.'}
          {order.status === 'PREPARING' && 'Chef is preparing your order now.'}
          {order.status === 'READY' && `Your order is ready and on its way to Table ${tableLabel}!`}
          {order.status === 'SERVED' && 'Order served — enjoy your meal!'}
          {order.status === 'REJECTED' && `Order rejected: ${order.reject_reason ?? 'Unavailable'}`}
          {order.status === 'CANCELLED_BY_CUSTOMER' && 'Order cancelled.'}
        </p>

        {/* ETA Display */}
        {activeEtaIso && (order.status === 'ACCEPTED' || order.status === 'PREPARING') && (
          <div className="mt-4 rounded-xl bg-surface-muted p-4">
            <p className="text-2xl font-bold text-ink">
              {remainingMin !== null ? `about ${remainingMin} min` : ''}
            </p>
            <p className="text-xs text-ink-muted">around {formatClockTime(activeEtaIso)}</p>
          </div>
        )}

        {/* Delay Amber Banner */}
        {order.is_delayed && order.new_eta_at && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <p className="font-semibold">
              Running a few minutes late. New estimate {formatClockTime(order.new_eta_at)}
            </p>
            {order.eta_at && (
              <p className="mt-1 text-xs text-amber-800">
                Previous estimate: <span className="line-through">{formatClockTime(order.eta_at)}</span>
                {order.delay_reason ? ` · Reason: ${order.delay_reason}` : ''}
              </p>
            )}
          </div>
        )}

        {/* Progress Stepper */}
        {stepIndex >= 0 && (
          <ol className="mt-6 grid grid-cols-5 gap-1 text-center text-[11px]">
            {STEPS.map((st, idx) => {
              const done = idx <= stepIndex;
              return (
                <li key={st} className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      done ? 'bg-accent text-accent-ink' : 'bg-surface-muted text-ink-muted'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className={done ? 'font-semibold text-ink' : 'text-ink-muted'}>
                    {st.charAt(0) + st.slice(1).toLowerCase()}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {/* Actions */}
        <div className="mt-6 space-y-2">
          {order.status === 'PLACED' && order.is_own_order && (
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] w-full rounded-xl border border-red-300 text-sm font-semibold text-red-800"
            >
              Cancel Order
            </button>
          )}

          {(showStillWaiting || order.status === 'ACCEPTED' || order.status === 'PREPARING') && (
            <button
              type="button"
              onClick={handleCallWaiter}
              disabled={waiterCalled}
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-muted text-sm font-semibold text-ink disabled:opacity-60"
            >
              {waiterCalled
                ? 'Waiter Notified'
                : showStillWaiting
                  ? 'Still waiting. Tap to call a waiter'
                  : 'Call waiter'}
            </button>
          )}

          {order.status === 'REJECTED' && (
            <Link
              href={backToMenuHref}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-accent text-sm font-semibold text-accent-ink"
            >
              Edit Cart &amp; Reorder
            </Link>
          )}

          {order.status === 'SERVED' && order.is_own_order && (
            <div className="rounded-xl border border-border bg-surface-muted p-4 text-center">
              <p className="text-sm font-semibold">
                {ratingSent ? 'Thanks for your feedback!' : 'How was your order?'}
              </p>
              <div className="mt-2 flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={ratingSent !== null}
                    onClick={async () => {
                      const res = await fetch(`/api/orders/${order.id}/feedback`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ rating: r }),
                      });
                      if (res.ok) setRatingSent(r);
                    }}
                    className={`min-h-[44px] min-w-[44px] rounded-xl border text-base font-semibold ${
                      ratingSent === r ? 'bg-accent text-accent-ink' : 'bg-surface'
                    }`}
                  >
                    {r}★
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Honest Web Push Notice */}
      <section className="mt-4 rounded-card border border-border bg-surface p-4 text-xs text-ink-muted">
        <p className="font-semibold text-ink">Live Updates</p>
        <p className="mt-1">
          This screen updates automatically without refreshing. On iPhone, Web Push works only after
          &ldquo;Add to Home Screen&rdquo;.
        </p>
      </section>
    </main>
  );
}
