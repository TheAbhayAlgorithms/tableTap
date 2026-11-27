'use client';

import { useState } from 'react';

export interface AdminTableRow {
  id: string;
  label: string;
  slug: string;
  zone: 'Indoor' | 'Patio' | 'Counter';
  capacity: number;
  qr_version: number;
  active: boolean;
  needs_attention: boolean;
  status: 'Free' | 'Occupied' | 'Needs attention';
}

export function TablesManager({ initialTables }: { initialTables: AdminTableRow[] }) {
  const [tables, setTables] = useState<AdminTableRow[]>(initialTables);
  const [label, setLabel] = useState('');
  const [zone, setZone] = useState<'Indoor' | 'Patio' | 'Counter'>('Indoor');
  const [capacity, setCapacity] = useState(4);
  const [rotatedQr, setRotatedQr] = useState<{
    tableId: string;
    label: string;
    qrUrl: string;
    qrToken: string;
    svg?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, zone, capacity }),
      });
      const data = (await res.json()) as {
        error?: string;
        table?: AdminTableRow;
        qrUrl?: string;
        qrToken?: string;
      };
      if (!res.ok || !data.table) {
        setError(data.error ?? 'Failed to create table');
        return;
      }
      setTables((prev) => [...prev, { ...data.table!, status: 'Free' }]);
      setLabel('');
      if (data.qrUrl && data.qrToken) {
        setRotatedQr({
          tableId: data.table.id,
          label: data.table.label,
          qrUrl: data.qrUrl,
          qrToken: data.qrToken,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate(row: AdminTableRow) {
    setError(null);
    const res = await fetch(`/api/tables/${row.id}/regenerate-qr`, { method: 'POST' });
    const data = (await res.json()) as {
      error?: string;
      qrVersion?: number;
      qrToken?: string;
      qrUrl?: string;
      svg?: string;
    };
    if (!res.ok || !data.qrUrl || !data.qrToken) {
      setError(data.error ?? 'Failed to rotate QR');
      return;
    }
    setTables((prev) =>
      prev.map((t) => (t.id === row.id ? { ...t, qr_version: data.qrVersion ?? t.qr_version } : t)),
    );
    setRotatedQr({
      tableId: row.id,
      label: row.label,
      qrUrl: data.qrUrl,
      qrToken: data.qrToken,
      svg: data.svg,
    });
  }

  async function toggleActive(row: AdminTableRow) {
    const res = await fetch(`/api/tables/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !row.active }),
    });
    const data = (await res.json()) as { table?: AdminTableRow };
    if (res.ok && data.table) {
      setTables((prev) => prev.map((t) => (t.id === row.id ? { ...t, active: data.table!.active } : t)));
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-card border border-border bg-surface p-5 shadow-sm"
      >
        <h3 className="font-display text-lg font-semibold text-ink">Add Table</h3>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            placeholder="Label (e.g. T7 or Window 2)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <select
            value={zone}
            onChange={(e) => setZone(e.target.value as 'Indoor' | 'Patio' | 'Counter')}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          >
            <option value="Indoor">Indoor</option>
            <option value="Patio">Patio</option>
            <option value="Counter">Counter</option>
          </select>
          <input
            type="number"
            min={1}
            max={50}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create Table'}
          </button>
        </div>
      </form>

      {rotatedQr && (
        <div className="rounded-card border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h4 className="font-display text-lg font-semibold text-ink">
                New QR Ready — Table {rotatedQr.label}
              </h4>
              <p className="mt-1 break-all text-xs text-ink-muted">{rotatedQr.qrUrl}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`/api/tables/${rotatedQr.tableId}/qr?token=${encodeURIComponent(rotatedQr.qrToken)}&format=svg`}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-border px-4 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  Download SVG
                </a>
                <a
                  href={`/api/tables/${rotatedQr.tableId}/qr?token=${encodeURIComponent(rotatedQr.qrToken)}&format=png`}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-border px-4 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  Download PNG
                </a>
              </div>
            </div>
            {rotatedQr.svg && (
              <div
                className="h-36 w-36 rounded-xl border border-border bg-white p-2"
                dangerouslySetInnerHTML={{ __html: rotatedQr.svg }}
              />
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((row) => (
          <div key={row.id} className="rounded-card border border-border bg-surface p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-xl font-semibold text-ink">{row.label}</h3>
                <p className="text-xs text-ink-muted">
                  {row.zone} · {row.capacity} seats · QR v{row.qr_version}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  row.status === 'Needs attention'
                    ? 'bg-red-100 text-red-900'
                    : row.status === 'Occupied'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-green-100 text-green-900'
                }`}
              >
                {row.status}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleRegenerate(row)}
                className="min-h-[44px] flex-1 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-ink"
              >
                Regenerate QR
              </button>
              <button
                type="button"
                onClick={() => toggleActive(row)}
                className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
              >
                {row.active ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
