'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  PROTOTYPE_CATEGORIES,
  type PrototypeMenuItem,
} from '@/lib/prototype/menu';

const CATEGORY_OPTIONS = PROTOTYPE_CATEGORIES.filter((c) => c !== 'All') as Array<
  PrototypeMenuItem['category']
>;

export default function AdminMenuPage() {
  const [pinInput, setPinInput] = useState('');
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [items, setItems] = useState<PrototypeMenuItem[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PrototypeMenuItem['category']>('Coffee & Drinks');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [tag, setTag] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function loadMenu() {
    try {
      const res = await fetch('/api/prototype/menu', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch {
      // Ignore transient errors
    }
  }

  useEffect(() => {
    if (verifiedPin) {
      loadMenu();
    }
  }, [verifiedPin]);

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    if (!/^\d{6}$/.test(pinInput)) {
      setPinError('Please enter a valid 6-digit PIN.');
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch('/api/prototype/admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error ?? 'Incorrect PIN');
        setVerifying(false);
        return;
      }
      setVerifiedPin(pinInput);
    } catch {
      setPinError('Network error. Try again.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!verifiedPin) return;
    setFormError(null);
    setFormMessage(null);
    setSaving(true);

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormError('Please enter a valid price.');
      setSaving(false);
      return;
    }

    try {
      const res = await fetch('/api/prototype/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: verifiedPin,
          name,
          category,
          description,
          price: numericPrice,
          tag: tag.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? 'Failed to add item');
        setSaving(false);
        return;
      }
      setItems(data.items);
      setName('');
      setDescription('');
      setPrice('');
      setTag('');
      setFormMessage(`Added "${data.item.name}" — QR menu updated automatically.`);
    } catch {
      setFormError('Network error while adding item.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(id: string) {
    if (!verifiedPin) return;
    setFormError(null);
    setFormMessage(null);
    try {
      const res = await fetch('/api/prototype/menu', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: verifiedPin, id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? 'Failed to remove item');
        return;
      }
      setItems(data.items);
    } catch {
      setFormError('Network error while removing item.');
    }
  }

  if (!verifiedPin) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-5 py-12">
        <div className="rounded-card border border-border bg-surface p-6 shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-ink">Admin Access</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Enter the 6-digit PIN to manage menu items.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-5 space-y-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              placeholder="••••••"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-xl border border-border bg-surface-muted px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-ink outline-none focus:border-accent"
            />
            {pinError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              disabled={verifying || pinInput.length !== 6}
              className="min-h-[44px] w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50"
            >
              {verifying ? 'Verifying…' : 'Unlock Menu'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link href="/" className="text-xs font-semibold text-ink-muted hover:text-ink">
              ← Back to Kitchen Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-bg pb-12">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Menu Manager</h1>
            <p className="text-xs text-ink-muted">
              Add new items here — the QR menu updates automatically
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/prototype/qr"
              download="tabletap-menu-qr.png"
              className="rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-ink hover:bg-border/40"
            >
              Download Menu QR
            </a>
            <Link
              href="/"
              className="rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-ink hover:bg-border/40"
            >
              Kitchen Dashboard
            </Link>
            <Link
              href="/menu"
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90"
            >
              View QR Menu
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-5 py-6">
        <section className="rounded-card border border-border bg-surface p-5 shadow-sm">
          <h2 className="font-display text-lg font-semibold text-ink">Add New Food Item</h2>
          <form onSubmit={handleAddItem} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Item Name
              <input
                type="text"
                required
                placeholder="e.g. Hazelnut Cold Coffee"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PrototypeMenuItem['category'])}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted sm:col-span-2">
              Description
              <input
                type="text"
                required
                placeholder="Short description of the dish"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Price (₹)
              <input
                type="number"
                min={0}
                step="1"
                required
                placeholder="e.g. 190"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Tag (Optional)
              <input
                type="text"
                placeholder="e.g. New, Veg, Popular"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent"
              />
            </label>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'Adding…' : '+ Add to Menu'}
              </button>
            </div>
          </form>

          {formMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {formMessage}
            </p>
          )}
          {formError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </p>
          )}
        </section>

        <section className="rounded-card border border-border bg-surface p-5 shadow-sm">
          <h2 className="font-display text-lg font-semibold text-ink">
            Current Menu Items ({items.length})
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{item.name}</span>
                    <span className="text-xs font-semibold text-ink">₹{item.price}</span>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                      {item.category}
                    </span>
                    {item.tag && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">{item.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteItem(item.id)}
                  className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-red-300 hover:text-red-600"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
