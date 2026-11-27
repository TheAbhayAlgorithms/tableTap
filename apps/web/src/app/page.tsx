import Link from 'next/link';
import { t } from '@tabletap/core';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-5 py-12">
      <div className="rounded-card border border-border bg-surface p-6 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
          {t('en', 'demoModeBanner')}
        </span>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">
          {t('en', 'appName')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Privacy-first QR table ordering for cafes. Scan a table QR to browse the menu and track
          your order live with zero signups or personal data.
        </p>

        <div className="mt-6 grid gap-3">
          <Link
            href="/t/t1"
            className="flex min-h-[44px] items-center justify-between rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <span>Customer App (Demo Table T1)</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/kitchen"
            className="flex min-h-[44px] items-center justify-between rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-border/40"
          >
            <span>Kitchen Dashboard (KDS)</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/admin"
            className="flex min-h-[44px] items-center justify-between rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-border/40"
          >
            <span>Admin Console</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
