'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function KitchenLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'pin' | 'email'>('pin');
  const [pin, setPin] = useState('');
  const [cafeSlug, setCafeSlug] = useState('brew-and-bite');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitPin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/staff/pin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cafeSlug, pin }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'PIN login failed');
        return;
      }
      router.push('/kitchen');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Login failed');
        return;
      }
      router.push('/kitchen');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="tt-kitchen-dark flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-ink">
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-semibold">Kitchen Display Sign-In</h1>
          <Link href="/" className="text-xs font-medium text-ink-muted hover:text-ink">
            Home
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold ${
              mode === 'pin' ? 'bg-accent text-accent-ink' : 'text-ink-muted'
            }`}
          >
            PIN Quick-Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('email');
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold ${
              mode === 'email' ? 'bg-accent text-accent-ink' : 'text-ink-muted'
            }`}
          >
            Email &amp; Password
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </div>
        )}

        {mode === 'pin' ? (
          <form onSubmit={submitPin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="cafe-slug" className="block text-sm font-medium text-ink-muted">
                Cafe Slug
              </label>
              <input
                id="cafe-slug"
                value={cafeSlug}
                onChange={(e) => setCafeSlug(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface-muted px-3 text-base text-ink"
                required
              />
            </div>

            <div>
              <label htmlFor="pin-input" className="block text-sm font-medium text-ink-muted">
                Staff PIN (4–6 digits)
              </label>
              <input
                id="pin-input"
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="mt-1 min-h-[52px] w-full rounded-xl border border-border bg-surface-muted px-4 text-center text-2xl tracking-[0.5em] text-ink"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', '⌫'].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'Clear') setPin('');
                    else if (key === '⌫') setPin((p) => p.slice(0, -1));
                    else if (pin.length < 6) setPin((p) => p + key);
                  }}
                  className="min-h-[48px] rounded-xl border border-border bg-surface-muted text-lg font-semibold text-ink hover:bg-border/40"
                >
                  {key}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading || pin.length < 4}
              className="min-h-[48px] w-full rounded-xl bg-accent text-base font-semibold text-accent-ink disabled:opacity-50"
            >
              {loading ? 'Unlocking…' : 'Unlock Kitchen'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitEmail} className="mt-5 space-y-4">
            <div>
              <label htmlFor="staff-email" className="block text-sm font-medium text-ink-muted">
                Email
              </label>
              <input
                id="staff-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface-muted px-3 text-base text-ink"
                required
              />
            </div>
            <div>
              <label htmlFor="staff-password" className="block text-sm font-medium text-ink-muted">
                Password
              </label>
              <input
                id="staff-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface-muted px-3 text-base text-ink"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] w-full rounded-xl bg-accent text-base font-semibold text-accent-ink disabled:opacity-50"
            >
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
