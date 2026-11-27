'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  computeOrderPricing,
  formatMinorCurrency,
  t,
  type SupportedLocale,
} from '@tabletap/core';
import { useCartStore } from '@/lib/stores/cart';

export interface CustomerMenuCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface CustomerMenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_minor: number;
  image_url: string | null;
  diet_type: 'veg' | 'non_veg' | 'egg';
  tags: string[];
  is_available: boolean;
  prep_minutes: number;
}

export interface CustomerModifierGroup {
  id: string;
  item_id: string;
  name: string;
  min_select: number;
  max_select: number;
}

export interface CustomerModifierOption {
  id: string;
  group_id: string;
  name: string;
  price_delta_minor: number;
  is_available: boolean;
}

export interface TableOrderSummary {
  id: string;
  order_no: string;
  status: string;
  total_minor: number;
  is_own_order: boolean;
  eta_minutes: number | null;
  is_delayed: boolean;
  reject_reason: string | null;
  placed_at: string;
}

interface Props {
  cafe: {
    id: string;
    name: string;
    currency: string;
    taxPct: number;
    servicePct: number;
  };
  table: {
    label: string;
    slug: string;
  };
  qrToken: string;
  categories: CustomerMenuCategory[];
  items: CustomerMenuItem[];
  modifierGroups: CustomerModifierGroup[];
  modifierOptions: CustomerModifierOption[];
}

export function CustomerMenuApp({
  cafe,
  table,
  qrToken,
  categories,
  items,
  modifierGroups,
  modifierOptions,
}: Props) {
  const router = useRouter();
  const [locale, setLocale] = useState<SupportedLocale>('en');
  const [tab, setTab] = useState<'menu' | 'orders'>('menu');
  const [activeCategory, setActiveCategory] = useState<string>(categories[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<CustomerMenuItem | null>(null);
  const [selectedMods, setSelectedMods] = useState<Record<string, string[]>>({});
  const [itemNote, setItemNote] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<TableOrderSummary[]>([]);
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [sessionFallbackToken, setSessionFallbackToken] = useState<string | null>(null);

  const {
    lines,
    orderNote,
    pendingIdempotencyKey,
    addLine,
    updateQty,
    setOrderNote,
    clearCart,
  } = useCartStore();

  useEffect(() => {
    let active = true;
    async function initSession() {
      const res = await fetch('/api/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableSlug: table.slug, token: qrToken }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { signedToken?: string };
      if (active && data.signedToken) {
        setSessionFallbackToken(data.signedToken);
        try {
          window.localStorage.setItem(`tt_sess_${table.slug}`, data.signedToken);
        } catch {
          // Ignore storage quota errors
        }
      }
      await refreshOrders(data.signedToken);
    }
    void initSession();
    return () => {
      active = false;
    };
  }, [table.slug, qrToken]);

  async function refreshOrders(fallbackToken?: string) {
    const token = fallbackToken ?? sessionFallbackToken;
    const res = await fetch('/api/orders', {
      headers: token ? { 'x-tabletap-session': token } : undefined,
    });
    if (res.ok) {
      const data = (await res.json()) as { orders?: TableOrderSummary[] };
      setOrders(data.orders ?? []);
    }
  }

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (q) return item.name.toLowerCase().includes(q);
      return !activeCategory || item.category_id === activeCategory;
    });
  }, [items, activeCategory, search]);

  const pricing = useMemo(() => {
    return computeOrderPricing(
      lines.map((l) => ({
        unitPriceMinor: l.unitPriceMinor,
        modifierDeltasMinor: l.modifiers.map((m) => m.priceDeltaMinor),
        qty: l.qty,
      })),
      cafe.taxPct,
      cafe.servicePct,
    );
  }, [lines, cafe.taxPct, cafe.servicePct]);

  const totalCount = lines.reduce((sum, l) => sum + l.qty, 0);

  function openItemSheet(item: CustomerMenuItem) {
    if (!item.is_available) return;
    const groups = modifierGroups.filter((g) => g.item_id === item.id);
    const defaults: Record<string, string[]> = {};
    for (const g of groups) {
      const opts = modifierOptions.filter((o) => o.group_id === g.id && o.is_available);
      if (g.min_select >= 1 && opts[0]) {
        defaults[g.id] = [opts[0].id];
      } else {
        defaults[g.id] = [];
      }
    }
    setSelectedMods(defaults);
    setItemNote('');
    setItemQty(1);
    setSelectedItem(item);
  }

  function handleAddSelectedItem() {
    if (!selectedItem) return;
    const chosenModIds = Object.values(selectedMods).flat();
    const chosenMods = modifierOptions
      .filter((o) => chosenModIds.includes(o.id))
      .map((o) => ({ id: o.id, name: o.name, priceDeltaMinor: o.price_delta_minor }));

    addLine({
      itemId: selectedItem.id,
      name: selectedItem.name,
      unitPriceMinor: selectedItem.price_minor,
      qty: itemQty,
      modifiers: chosenMods,
      note: itemNote.trim() || undefined,
    });
    setSelectedItem(null);
  }

  async function handlePlaceOrder() {
    if (placing || lines.length === 0) return;
    setPlacing(true);
    setOrderError(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionFallbackToken ? { 'x-tabletap-session': sessionFallbackToken } : {}),
        },
        body: JSON.stringify({
          idempotencyKey: pendingIdempotencyKey,
          customerNote: orderNote.trim() || undefined,
          items: lines.map((l) => ({
            itemId: l.itemId,
            qty: l.qty,
            modifierOptionIds: l.modifiers.map((m) => m.id),
            note: l.note,
          })),
        }),
      });
      const data = (await res.json()) as { error?: string; order?: { id: string } };
      if (!res.ok) {
        setOrderError(data.error ?? 'Could not place order');
        return;
      }
      clearCart();
      setCartOpen(false);
      if (data.order?.id) {
        router.push(`/t/${table.slug}/order/${data.order.id}?k=${encodeURIComponent(qrToken)}`);
        return;
      }
      await refreshOrders();
      setTab('orders');
    } finally {
      setPlacing(false);
    }
  }

  async function handleCancelOrder(orderId: string) {
    const res = await fetch(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: sessionFallbackToken ? { 'x-tabletap-session': sessionFallbackToken } : undefined,
    });
    if (res.ok) {
      await refreshOrders();
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-md bg-bg pb-28 text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-lg font-semibold leading-tight">{cafe.name}</h1>
            <span className="mt-0.5 inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
              {t(locale, 'tableChip', { label: table.label })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'en' ? 'hi' : 'en'))}
              className="min-h-[44px] rounded-full border border-border bg-surface px-3 text-xs font-semibold"
              aria-label="Toggle language"
            >
              {locale === 'en' ? 'हिं' : 'EN'}
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold ${
              tab === 'menu' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
            }`}
          >
            {t(locale, 'menuTitle')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('orders');
              void refreshOrders();
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold ${
              tab === 'orders' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
            }`}
          >
            Orders ({orders.length})
          </button>
        </div>
      </header>

      {tab === 'menu' ? (
        <main className="px-4 pt-3">
          <input
            type="search"
            placeholder="Search dishes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm"
          />

          {/* Sticky category pills */}
          {!search && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`min-h-[44px] shrink-0 rounded-full px-4 text-xs font-semibold ${
                    activeCategory === cat.id
                      ? 'bg-accent text-accent-ink'
                      : 'border border-border bg-surface text-ink-muted'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {/* Dish cards */}
          <div className="mt-3 space-y-3">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className={`flex gap-3 rounded-card border border-border bg-surface p-3 shadow-sm ${
                  !item.is_available ? 'opacity-60' : ''
                }`}
              >
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    loading="lazy"
                    className="h-24 w-24 shrink-0 rounded-xl object-cover"
                  />
                )}
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        aria-label={item.diet_type}
                        className={`inline-block h-2.5 w-2.5 rounded-full ${
                          item.diet_type === 'veg'
                            ? 'bg-green-700'
                            : item.diet_type === 'egg'
                              ? 'bg-amber-600'
                              : 'bg-red-700'
                        }`}
                      />
                      <h2 className="font-display text-base font-semibold text-ink">{item.name}</h2>
                    </div>
                    {item.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-sm font-semibold">
                      {formatMinorCurrency(item.price_minor, cafe.currency)}
                    </span>
                    <button
                      type="button"
                      disabled={!item.is_available}
                      onClick={() => openItemSheet(item)}
                      className="min-h-[44px] rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink disabled:bg-surface-muted disabled:text-ink-muted"
                    >
                      {item.is_available ? t(locale, 'addToCart') : t(locale, 'unavailable')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </main>
      ) : (
        <main className="space-y-3 px-4 pt-4">
          {orders.length === 0 ? (
            <div className="rounded-card border border-border bg-surface p-6 text-center text-sm text-ink-muted">
              No active orders for Table {table.label} yet.
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="rounded-card border border-border bg-surface p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-display text-lg font-semibold">{ord.order_no}</span>
                    <span className="ml-2 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                      {ord.is_own_order ? 'Your order' : 'Table order'}
                    </span>
                  </div>
                  <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                    {ord.status}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold">
                  {formatMinorCurrency(ord.total_minor, cafe.currency)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href={`/t/${table.slug}/order/${ord.id}?k=${encodeURIComponent(qrToken)}`}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink"
                  >
                    Track Live →
                  </Link>
                  {ord.is_own_order && ord.status === 'PLACED' && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(ord.id)}
                      className="min-h-[44px] rounded-xl border border-red-300 px-4 text-xs font-semibold text-red-800"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </main>
      )}

      {/* Persistent Bottom Cart Bar */}
      {totalCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md border-t border-border bg-surface p-3 shadow-lg">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink"
          >
            <span>
              {totalCount} {totalCount === 1 ? 'item' : 'items'}
            </span>
            <span>
              {t(locale, 'viewCart')} · {formatMinorCurrency(pricing.totalMinor, cafe.currency)}
            </span>
          </button>
        </div>
      )}

      {/* Item Detail Sheet */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
        >
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-surface p-5">
            <div className="flex items-start justify-between">
              <h2 className="font-display text-xl font-semibold">{selectedItem.name}</h2>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-[44px] min-w-[44px] rounded-full text-sm font-semibold text-ink-muted"
              >
                ✕
              </button>
            </div>
            {selectedItem.description && (
              <p className="mt-1 text-sm text-ink-muted">{selectedItem.description}</p>
            )}

            {modifierGroups
              .filter((g) => g.item_id === selectedItem.id)
              .map((group) => {
                const opts = modifierOptions.filter((o) => o.group_id === group.id && o.is_available);
                const current = selectedMods[group.id] ?? [];
                return (
                  <div key={group.id} className="mt-4">
                    <h3 className="text-sm font-semibold">{group.name}</h3>
                    <div className="mt-2 space-y-2">
                      {opts.map((opt) => {
                        const checked = current.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              if (group.max_select === 1) {
                                setSelectedMods((prev) => ({ ...prev, [group.id]: [opt.id] }));
                              } else {
                                setSelectedMods((prev) => ({
                                  ...prev,
                                  [group.id]: checked
                                    ? current.filter((id) => id !== opt.id)
                                    : [...current, opt.id],
                                }));
                              }
                            }}
                            className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 text-sm ${
                              checked ? 'border-accent bg-accent-soft/50 font-semibold' : 'border-border'
                            }`}
                          >
                            <span>{opt.name}</span>
                            <span>
                              {opt.price_delta_minor > 0
                                ? `+${formatMinorCurrency(opt.price_delta_minor, cafe.currency)}`
                                : 'Included'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            <div className="mt-4">
              <label htmlFor="item-note" className="block text-xs font-medium text-ink-muted">
                Special note ({t(locale, 'orderNotePrivacyWarning')})
              </label>
              <input
                id="item-note"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="e.g., Less sugar, extra hot"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
              />
            </div>

            <div className="mt-5 flex items-center gap-3">
              <div className="flex items-center rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                  className="min-h-[44px] min-w-[44px] text-lg font-semibold"
                >
                  −
                </button>
                <span className="px-3 text-sm font-semibold">{itemQty}</span>
                <button
                  type="button"
                  onClick={() => setItemQty((q) => Math.min(50, q + 1))}
                  className="min-h-[44px] min-w-[44px] text-lg font-semibold"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={handleAddSelectedItem}
                className="min-h-[48px] flex-1 rounded-xl bg-accent text-sm font-semibold text-accent-ink"
              >
                {t(locale, 'addToCart')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart Bottom Sheet */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50"
        >
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">Your Cart</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="min-h-[44px] min-w-[44px] text-sm font-semibold text-ink-muted"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 space-y-3">
              {lines.map((line) => (
                <div
                  key={line.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div>
                    <p className="text-sm font-semibold">{line.name}</p>
                    {line.modifiers.length > 0 && (
                      <p className="text-xs text-ink-muted">
                        {line.modifiers.map((m) => m.name).join(', ')}
                      </p>
                    )}
                    {line.note && <p className="text-xs italic text-ink-muted">{line.note}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQty(line.key, line.qty - 1)}
                      className="min-h-[44px] min-w-[36px] rounded-lg border border-border text-sm"
                    >
                      −
                    </button>
                    <span className="text-sm font-semibold">{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(line.key, line.qty + 1)}
                      className="min-h-[44px] min-w-[36px] rounded-lg border border-border text-sm"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="order-note" className="block text-xs font-medium text-ink-muted">
                Order note ({t(locale, 'orderNotePrivacyWarning')})
              </label>
              <input
                id="order-note"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Any allergy or kitchen note"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
              />
            </div>

            <div className="mt-4 space-y-1 rounded-xl bg-surface-muted p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted">Subtotal</span>
                <span>{formatMinorCurrency(pricing.subtotalMinor, cafe.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">GST ({cafe.taxPct}%)</span>
                <span>{formatMinorCurrency(pricing.taxMinor, cafe.currency)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
                <span>Total</span>
                <span>{formatMinorCurrency(pricing.totalMinor, cafe.currency)}</span>
              </div>
            </div>

            <p className="mt-3 text-xs text-ink-muted">{t(locale, 'payAtCounterNote')}</p>

            {orderError && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {orderError}
              </p>
            )}

            <button
              type="button"
              disabled={placing || lines.length === 0}
              onClick={handlePlaceOrder}
              className="mt-4 min-h-[48px] w-full rounded-xl bg-accent text-sm font-semibold text-accent-ink disabled:opacity-50"
            >
              {placing ? 'Placing order…' : t(locale, 'placeOrder')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
