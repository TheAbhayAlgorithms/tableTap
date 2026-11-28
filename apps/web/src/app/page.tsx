'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';

export default function HomePage() {
  const [menuUrl, setMenuUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const url = `${window.location.origin}/menu`;
    setMenuUrl(url);
    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: {
        dark: '#1c1917',
        light: '#ffffff',
      },
    })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => {});
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-5 py-10">
      <div className="rounded-card border border-border bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            TableTap Prototype
          </span>
          <Link
            href="/kitchen"
            className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            Go to Kitchen Dashboard →
          </Link>
        </div>

        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">
          Scan QR to Open Menu
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Scan this QR code with your phone camera to browse the menu, enter your table number, and
          place an order. Open the Kitchen Dashboard to accept orders and set preparation time.
        </p>

        <div className="mt-6 flex flex-col items-center rounded-2xl border border-border bg-surface-muted p-6">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR code to open TableTap menu"
              className="h-60 w-60 rounded-xl border border-border bg-white p-2 shadow-sm"
            />
          ) : (
            <div className="flex h-60 w-60 items-center justify-center rounded-xl border border-border bg-white text-sm text-ink-muted">
              Generating QR…
            </div>
          )}

          {menuUrl && (
            <p className="mt-3 break-all text-center font-mono text-xs text-ink-muted">
              {menuUrl}
            </p>
          )}

          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download="tabletap-menu-qr.png"
              className="mt-4 inline-flex min-h-[40px] items-center rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-border/40"
            >
              Download QR Code (PNG)
            </a>
          )}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link
            href="/menu"
            className="flex min-h-[44px] items-center justify-between rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <span>Open Customer Menu</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/kitchen"
            className="flex min-h-[44px] items-center justify-between rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-border/40"
          >
            <span>Open Kitchen Dashboard</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
