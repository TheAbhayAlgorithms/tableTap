'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DelayReason, OrderStatus, RejectReason } from '@tabletap/core';

export interface KdsOrderItem {
  id: string;
  item_id: string;
  name_snapshot: string;
  qty: number;
  note: string | null;
  order_item_modifiers: Array<{ id: string; name_snapshot: string; price_delta_minor: number }>;
}

export interface KdsOrder {
  id: string;
  session_id?: string;
  order_no: string;
  status: OrderStatus;
  is_delayed: boolean;
  eta_minutes: number | null;
  eta_at: string | null;
  new_eta_at: string | null;
  customer_note: string | null;
  reject_reason: string | null;
  delay_reason: string | null;
  placed_at: string;
  accepted_at: string | null;
  tables: { label: string; zone: string } | null;
  order_items: KdsOrderItem[];
}

export interface KdsMenuItem {
  id: string;
  name: string;
  station: 'Bar' | 'Kitchen' | 'Bakery';
  is_available: boolean;
  prep_minutes: number;
}

const ALLERGY_REGEX = /\b(nut|nuts|peanut|almond|cashew|gluten|wheat|dairy|lactose|soy|allergy|allergic)\b/i;

function hasAllergyNote(order: KdsOrder): boolean {
  if (order.customer_note && ALLERGY_REGEX.test(order.customer_note)) return true;
  return order.order_items.some((i) => i.note && ALLERGY_REGEX.test(i.note));
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function KitchenBoard({
  initialOrders,
  initialMenuItems,
}: {
  initialOrders: KdsOrder[];
  initialMenuItems: KdsMenuItem[];
}) {
  const [orders, setOrders] = useState<KdsOrder[]>(initialOrders);
  const [menuItems, setMenuItems] = useState<KdsMenuItem[]>(initialMenuItems);
  const [view, setView] = useState<'board' | 'prep' | '86'>('board');
  const [stationFilter, setStationFilter] = useState<'All' | 'Bar' | 'Kitchen' | 'Bakery'>('All');
  const [darkTheme, setDarkTheme] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [connected, setConnected] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [acceptTarget, setAcceptTarget] = useState<KdsOrder | null>(null);
  const [etaMinutes, setEtaMinutes] = useState(15);
  const [rejectTarget, setRejectTarget] = useState<KdsOrder | null>(null);
  const [rejectReason, setRejectReason] = useState<RejectReason>('Out of stock');
  const [rejectNote, setRejectNote] = useState('');
  const [delayTarget, setDelayTarget] = useState<KdsOrder | null>(null);
  const [delayAddMin, setDelayAddMin] = useState(10);
  const [delayReason, setDelayReason] = useState<DelayReason>('Rush');

  const prevPlacedIds = useRef<Set<string>>(
    new Set(initialOrders.filter((o) => o.status === 'PLACED').map((o) => o.id)),
  );

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/kitchen/orders');
      if (!res.ok) {
        setConnected(false);
        return;
      }
      setConnected(true);
      const data = (await res.json()) as { orders?: KdsOrder[]; menuItems?: KdsMenuItem[] };
      if (data.orders) {
        const nextPlaced = data.orders.filter((o) => o.status === 'PLACED');
        const hasNew = nextPlaced.some((o) => !prevPlacedIds.current.has(o.id));
        if (hasNew && soundEnabled) {
          playChime();
        }
        prevPlacedIds.current = new Set(nextPlaced.map((o) => o.id));
        setOrders(data.orders);
      }
      if (data.menuItems) setMenuItems(data.menuItems);
    } catch {
      setConnected(false);
    }
  }, [soundEnabled]);

  useEffect(() => {
    const poll = setInterval(() => void fetchOrders(), 3000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [fetchOrders]);

  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    if ('wakeLock' in navigator) {
      void (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } })
        .wakeLock.request('screen')
        .then((wl) => {
          wakeLock = wl;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLock) void wakeLock.release().catch(() => {});
    };
  }, []);

  async function runTransition(
    orderId: string,
    toStatus: OrderStatus,
    extra?: { etaMinutes?: number; rejectReason?: RejectReason; rejectNote?: string },
  ) {
    setActionError(null);
    const res = await fetch(`/api/kitchen/orders/${orderId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toStatus, ...extra }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setActionError(data.error ?? 'Transition rejected');
      return;
    }
    await fetchOrders();
  }

  async function runDelay() {
    if (!delayTarget) return;
    setActionError(null);
    const res = await fetch(`/api/kitchen/orders/${delayTarget.id}/delay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addMinutes: delayAddMin, reason: delayReason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setActionError(data.error ?? 'Delay failed');
      return;
    }
    setDelayTarget(null);
    await fetchOrders();
  }

  async function toggle86(item: KdsMenuItem) {
    const res = await fetch(`/api/kitchen/items/${item.id}/availability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAvailable: !item.is_available }),
    });
    if (res.ok) {
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, is_available: !item.is_available } : m)),
      );
    }
  }

  async function blockSession(sessionId: string) {
    const res = await fetch(`/api/kitchen/sessions/${sessionId}/block`, { method: 'POST' });
    if (res.ok) {
      await fetchOrders();
    }
  }

  const stationByItemId = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m.station])),
    [menuItems],
  );

  const visibleOrders = useMemo(() => {
    if (stationFilter === 'All') return orders;
    return orders.filter((o) =>
      o.order_items.some((i) => stationByItemId.get(i.item_id) === stationFilter),
    );
  }, [orders, stationFilter, stationByItemId]);

  const newOrders = visibleOrders.filter((o) => o.status === 'PLACED');
  const inProgressOrders = useMemo(() => {
    const list = visibleOrders.filter((o) => o.status === 'ACCEPTED' || o.status === 'PREPARING');
    // Sort overdue orders to the top
    return list.sort((a, b) => {
      const aEta = new Date(a.new_eta_at ?? a.eta_at ?? a.placed_at).getTime();
      const bEta = new Date(b.new_eta_at ?? b.eta_at ?? b.placed_at).getTime();
      const aOver = nowMs > aEta ? 1 : 0;
      const bOver = nowMs > bEta ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      return aEta - bEta;
    });
  }, [visibleOrders, nowMs]);
  const readyOrders = visibleOrders.filter((o) => o.status === 'READY');
  const completedOrders = visibleOrders.filter(
    (o) => o.status === 'SERVED' || o.status === 'REJECTED' || o.status === 'CANCELLED_BY_CUSTOMER',
  );

  const prepList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ord of [...newOrders, ...inProgressOrders]) {
      for (const item of ord.order_items) {
        counts.set(item.name_snapshot, (counts.get(item.name_snapshot) ?? 0) + item.qty);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [newOrders, inProgressOrders]);

  return (
    <div className={darkTheme ? 'tt-kitchen-dark bg-bg text-ink' : 'bg-[#faf7f2] text-[#1f1a17]'}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['board', 'prep', '86'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold ${
                view === v ? 'bg-accent text-accent-ink' : 'border border-border bg-surface-muted'
              }`}
            >
              {v === 'board' ? 'Board' : v === 'prep' ? 'Prep List' : '86 Items'}
            </button>
          ))}

          {(['All', 'Bar', 'Kitchen', 'Bakery'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStationFilter(st)}
              className={`min-h-[44px] rounded-full px-3 text-xs font-semibold ${
                stationFilter === st
                  ? 'bg-accent text-accent-ink'
                  : 'border border-border text-ink-muted'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              connected ? 'bg-green-900/50 text-green-200' : 'bg-red-900/60 text-red-200'
            }`}
          >
            {connected ? 'Live' : 'Reconnecting…'}
          </span>
          <button
            type="button"
            onClick={() => {
              setSoundEnabled((s) => !s);
              playChime();
            }}
            className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold"
          >
            Sound: {soundEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={playChime}
            className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold"
          >
            Test Chime
          </button>
          <button
            type="button"
            onClick={() => setDarkTheme((d) => !d)}
            className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold"
          >
            {darkTheme ? 'Light Mode' : 'Dark Mode'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) {
                void document.documentElement.requestFullscreen?.();
              } else {
                void document.exitFullscreen?.();
              }
            }}
            className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold"
          >
            Fullscreen
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="mx-5 mt-3 rounded-xl bg-red-900/70 px-4 py-3 text-base text-red-100">
          {actionError}
        </div>
      )}

      {view === 'board' && (
        <main className="mx-auto max-w-[1600px] space-y-6 p-5">
          <div className="grid gap-5 lg:grid-cols-3">
            {/* NEW COLUMN */}
            <section className="rounded-card border border-border bg-surface p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">New</h2>
                <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold text-accent-ink">
                  {newOrders.length}
                </span>
              </div>
              <div className="space-y-4">
                {newOrders.map((ord) => (
                  <article
                    key={ord.id}
                    className="rounded-card border-2 border-accent bg-surface-muted p-4"
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="text-[40px] font-bold leading-none">
                        {ord.tables?.label ?? '—'}
                      </span>
                      <span className="text-lg font-semibold text-ink-muted">{ord.order_no}</span>
                    </div>
                    {hasAllergyNote(ord) && (
                      <div className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-sm font-bold text-white">
                        ALLERGY ALERT
                      </div>
                    )}
                    <ul className="mt-3 space-y-2 text-[20px]">
                      {ord.order_items.map((item) => (
                        <li key={item.id}>
                          <span className="font-bold">{item.qty}×</span> {item.name_snapshot}
                          {item.order_item_modifiers.length > 0 && (
                            <p className="text-sm text-ink-muted">
                              {item.order_item_modifiers.map((m) => m.name_snapshot).join(', ')}
                            </p>
                          )}
                          {item.note && <p className="text-sm italic text-amber-300">{item.note}</p>}
                        </li>
                      ))}
                    </ul>
                    {ord.customer_note && (
                      <p className="mt-2 rounded-lg bg-black/20 p-2 text-base text-amber-200">
                        Note: {ord.customer_note}
                      </p>
                    )}
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEtaMinutes(15);
                          setAcceptTarget(ord);
                        }}
                        className="min-h-[52px] rounded-xl bg-green-700 text-lg font-bold text-white"
                      >
                        ACCEPT
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectReason('Out of stock');
                          setRejectNote('');
                          setRejectTarget(ord);
                        }}
                        className="min-h-[52px] rounded-xl bg-red-700 text-lg font-bold text-white"
                      >
                        REJECT
                      </button>
                    </div>
                    {ord.session_id && (
                      <button
                        type="button"
                        onClick={() => void blockSession(ord.session_id!)}
                        className="mt-2 min-h-[44px] w-full rounded-xl border border-red-400/50 text-xs font-semibold text-red-200"
                      >
                        Block Session
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>

            {/* IN PROGRESS COLUMN */}
            <section className="rounded-card border border-border bg-surface p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">In Progress</h2>
                <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-bold">
                  {inProgressOrders.length}
                </span>
              </div>
              <div className="space-y-4">
                {inProgressOrders.map((ord) => {
                  const targetIso = ord.new_eta_at ?? ord.eta_at;
                  const targetMs = targetIso ? new Date(targetIso).getTime() : nowMs;
                  const startMs = new Date(ord.accepted_at ?? ord.placed_at).getTime();
                  const totalWindow = Math.max(1, targetMs - startMs);
                  const elapsed = nowMs - startMs;
                  const remainingMin = Math.ceil((targetMs - nowMs) / 60_000);
                  const overdue = nowMs > targetMs;
                  const amber = !overdue && elapsed / totalWindow >= 0.8;

                  return (
                    <article
                      key={ord.id}
                      className={`rounded-card border-2 p-4 ${
                        overdue
                          ? 'border-red-500 bg-red-950/40'
                          : amber
                            ? 'border-amber-500 bg-amber-950/30'
                            : 'border-border bg-surface-muted'
                      }`}
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="text-[40px] font-bold leading-none">
                          {ord.tables?.label ?? '—'}
                        </span>
                        <div className="text-right">
                          <span className="block text-base font-semibold text-ink-muted">
                            {ord.order_no} · {ord.status}
                          </span>
                          <span
                            className={`text-base font-bold ${
                              overdue ? 'text-red-300' : amber ? 'text-amber-300' : 'text-green-300'
                            }`}
                          >
                            {overdue ? 'Overdue' : `${remainingMin}m left`}
                          </span>
                        </div>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-[20px]">
                        {ord.order_items.map((item) => (
                          <li key={item.id}>
                            <span className="font-bold">{item.qty}×</span> {item.name_snapshot}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {ord.status === 'ACCEPTED' && (
                          <button
                            type="button"
                            onClick={() => void runTransition(ord.id, 'PREPARING')}
                            className="min-h-[48px] flex-1 rounded-xl bg-accent px-4 text-base font-bold text-accent-ink"
                          >
                            Start Preparing
                          </button>
                        )}
                        {ord.status === 'PREPARING' && (
                          <button
                            type="button"
                            onClick={() => void runTransition(ord.id, 'READY')}
                            className="min-h-[48px] flex-1 rounded-xl bg-green-700 px-4 text-base font-bold text-white"
                          >
                            Mark Ready
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDelayAddMin(10);
                            setDelayReason('Rush');
                            setDelayTarget(ord);
                          }}
                          className="min-h-[48px] rounded-xl border border-amber-400 px-4 text-base font-bold text-amber-200"
                        >
                          Delay
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* READY COLUMN */}
            <section className="rounded-card border border-border bg-surface p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">Ready</h2>
                <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-bold">
                  {readyOrders.length}
                </span>
              </div>
              <div className="space-y-4">
                {readyOrders.map((ord) => (
                  <article key={ord.id} className="rounded-card border border-green-600 bg-surface-muted p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[40px] font-bold leading-none">
                        {ord.tables?.label ?? '—'}
                      </span>
                      <span className="text-lg font-semibold text-green-300">{ord.order_no}</span>
                    </div>
                    <ul className="mt-3 space-y-1 text-[20px]">
                      {ord.order_items.map((item) => (
                        <li key={item.id}>
                          <span className="font-bold">{item.qty}×</span> {item.name_snapshot}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => void runTransition(ord.id, 'SERVED')}
                      className="mt-4 min-h-[48px] w-full rounded-xl bg-green-700 text-base font-bold text-white"
                    >
                      Mark Served
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </div>

          {/* Collapsed Completed Today */}
          <section className="rounded-card border border-border bg-surface p-4">
            <button
              type="button"
              onClick={() => setShowCompleted((s) => !s)}
              className="flex min-h-[44px] w-full items-center justify-between text-left text-base font-semibold"
            >
              <span>Completed Today ({completedOrders.length})</span>
              <span>{showCompleted ? 'Hide' : 'Show'}</span>
            </button>
            {showCompleted && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {completedOrders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-border bg-surface-muted p-3 text-sm">
                    <span className="font-bold">{o.tables?.label}</span> · {o.order_no} · {o.status}
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {view === 'prep' && (
        <main className="mx-auto max-w-3xl p-5">
          <h2 className="text-2xl font-bold">Batch Prep List</h2>
          <div className="mt-4 space-y-2">
            {prepList.map(([name, qty]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded-card border border-border bg-surface px-5 py-4 text-[20px]"
              >
                <span className="font-semibold">{name}</span>
                <span className="rounded-full bg-accent px-4 py-1 font-bold text-accent-ink">
                  {qty}×
                </span>
              </div>
            ))}
          </div>
        </main>
      )}

      {view === '86' && (
        <main className="mx-auto max-w-4xl p-5">
          <h2 className="text-2xl font-bold">Quick Out-of-Stock (86)</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {menuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void toggle86(item)}
                className={`flex min-h-[52px] items-center justify-between rounded-card border px-4 text-left text-base font-semibold ${
                  item.is_available
                    ? 'border-border bg-surface'
                    : 'border-red-500 bg-red-950/50 text-red-200'
                }`}
              >
                <span>{item.name}</span>
                <span>{item.is_available ? 'In Stock' : '86 / Out'}</span>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* ACCEPT ETA Modal */}
      {acceptTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-card border border-border bg-surface p-6">
            <h3 className="text-xl font-bold">Accept {acceptTarget.order_no} — Set ETA</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {[5, 10, 15, 20, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEtaMinutes(m)}
                  className={`min-h-[48px] rounded-xl px-4 text-base font-bold ${
                    etaMinutes === m ? 'bg-accent text-accent-ink' : 'border border-border bg-surface-muted'
                  }`}
                >
                  {m} min
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setEtaMinutes((m) => Math.max(1, m - 1))}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-border text-lg font-bold"
              >
                −
              </button>
              <span className="text-xl font-bold">{etaMinutes} min</span>
              <button
                type="button"
                onClick={() => setEtaMinutes((m) => Math.min(120, m + 1))}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-border text-lg font-bold"
              >
                +
              </button>
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setAcceptTarget(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-border font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = acceptTarget.id;
                  setAcceptTarget(null);
                  void runTransition(id, 'ACCEPTED', { etaMinutes });
                }}
                className="min-h-[48px] flex-1 rounded-xl bg-green-700 font-bold text-white"
              >
                Confirm Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT Modal */}
      {rejectTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-card border border-border bg-surface p-6">
            <h3 className="text-xl font-bold">Reject {rejectTarget.order_no}</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {(['Out of stock', 'Kitchen closing', 'Too busy', 'Other'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold ${
                    rejectReason === r ? 'bg-red-700 text-white' : 'border border-border bg-surface-muted'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Optional note for customer"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              className="mt-4 min-h-[44px] w-full rounded-xl border border-border bg-surface-muted px-3 text-base"
            />
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-border font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = rejectTarget.id;
                  setRejectTarget(null);
                  void runTransition(id, 'REJECTED', {
                    rejectReason,
                    rejectNote: rejectNote.trim() || undefined,
                  });
                }}
                className="min-h-[48px] flex-1 rounded-xl bg-red-700 font-bold text-white"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELAY Modal */}
      {delayTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-card border border-border bg-surface p-6">
            <h3 className="text-xl font-bold">Delay {delayTarget.order_no}</h3>
            <div className="mt-4 flex gap-2">
              {[5, 10, 15].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDelayAddMin(m)}
                  className={`min-h-[44px] flex-1 rounded-xl font-bold ${
                    delayAddMin === m ? 'bg-amber-600 text-white' : 'border border-border bg-surface-muted'
                  }`}
                >
                  +{m} min
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(['Rush', 'Ingredient delay', 'Equipment', 'Other'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDelayReason(r)}
                  className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold ${
                    delayReason === r ? 'bg-accent text-accent-ink' : 'border border-border bg-surface-muted'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDelayTarget(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-border font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runDelay()}
                className="min-h-[48px] flex-1 rounded-xl bg-amber-600 font-bold text-white"
              >
                Send Delay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
