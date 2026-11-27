'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface AdminShellProps {
  displayName: string;
  role: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/staff', label: 'Staff & Roles' },
  { href: '/admin/tables', label: 'Tables & QR' },
  { href: '/admin/menu', label: 'Menu' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/reports', label: 'Reports' },
  { href: '/admin/settings', label: 'Settings' },
] as const;

export function AdminShell({ displayName, role, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/staff/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg md:flex-row">
      <aside className="w-full border-b border-border bg-surface p-4 md:w-64 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between md:block">
          <div>
            <h1 className="font-display text-xl font-semibold text-ink">TableTap Admin</h1>
            <p className="mt-0.5 text-xs text-ink-muted">
              {displayName} · <span className="capitalize">{role}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold text-ink-muted hover:text-ink md:hidden"
          >
            Sign Out
          </button>
        </div>

        <nav aria-label="Admin navigation" className="mt-5 flex flex-wrap gap-1 md:flex-col">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 hidden md:block">
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] w-full rounded-xl border border-border px-3 text-sm font-semibold text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8">{children}</main>
    </div>
  );
}
