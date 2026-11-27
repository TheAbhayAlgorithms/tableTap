'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        staff?: { role: string };
      };
      if (!res.ok) {
        setError(data.error ?? 'Sign-in failed');
        return;
      }
      if (data.staff?.role !== 'owner' && data.staff?.role !== 'manager') {
        setError('Access denied: Owner or Manager role required for Admin Console.');
        return;
      }
      router.push('/admin');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-semibold text-ink">Admin Console Sign-In</h1>
          <Link href="/" className="text-xs font-medium text-ink-muted hover:text-ink">
            Home
          </Link>
        </div>
        <p className="mt-1 text-sm text-ink-muted">Owner or Manager account required.</p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink"
              required
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="block text-sm font-medium text-ink">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-xl bg-accent text-sm font-semibold text-accent-ink disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign In to Admin'}
          </button>
        </form>
      </div>
    </main>
  );
}
