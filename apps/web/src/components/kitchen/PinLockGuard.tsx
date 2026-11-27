'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface PinLockGuardProps {
  idleTimeoutMs?: number;
  staffName: string;
  role: string;
  children: React.ReactNode;
}

export function PinLockGuard({
  idleTimeoutMs = 15 * 60_000,
  staffName,
  role,
  children,
}: PinLockGuardProps) {
  const router = useRouter();
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reset = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setLocked(true), idleTimeoutMs);
    };

    reset();
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    for (const ev of events) {
      window.addEventListener(ev, reset, { passive: true });
    }
    return () => {
      if (timer) clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, reset);
      }
    };
  }, [idleTimeoutMs]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setUnlocking(true);
    try {
      const res = await fetch('/api/staff/pin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cafeSlug: 'brew-and-bite', pin }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Invalid PIN');
        return;
      }
      setPin('');
      setLocked(false);
      router.refresh();
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/staff/logout', { method: 'POST' });
    router.push('/kitchen/login');
    router.refresh();
  }

  return (
    <div className="tt-kitchen-dark min-h-screen bg-bg text-ink">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3">
        <div>
          <span className="font-display text-xl font-semibold">TableTap KDS</span>
          <span className="ml-3 rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-ink-muted">
            {staffName} · {role}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocked(true)}
            className="min-h-[44px] rounded-xl border border-border bg-surface-muted px-4 text-sm font-semibold text-ink"
          >
            Lock Screen
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            Sign Out
          </button>
        </div>
      </header>

      {children}

      {locked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kitchen PIN Lock"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleUnlock}
            className="w-full max-w-sm rounded-card border border-border bg-surface p-6 text-ink shadow-2xl"
          >
            <h2 className="font-display text-xl font-semibold">Tablet Locked</h2>
            <p className="mt-1 text-sm text-ink-muted">Enter your 4–6 digit staff PIN to resume.</p>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-300">
                {error}
              </p>
            )}
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="mt-4 min-h-[52px] w-full rounded-xl border border-border bg-surface-muted px-4 text-center text-2xl tracking-[0.5em]"
              autoFocus
              required
            />
            <button
              type="submit"
              disabled={unlocking || pin.length < 4}
              className="mt-4 min-h-[48px] w-full rounded-xl bg-accent text-base font-semibold text-accent-ink disabled:opacity-50"
            >
              {unlocking ? 'Verifying…' : 'Unlock'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
