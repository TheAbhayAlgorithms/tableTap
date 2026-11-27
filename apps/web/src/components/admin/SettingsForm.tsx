'use client';

import { useState } from 'react';

interface SettingsProps {
  initial: {
    name: string;
    taxPct: number;
    servicePct: number;
    accentHex: string;
    occupancyGate: 'open' | 'confirm' | 'code';
    responseTimeoutMinutes: number;
    retentionDays: number;
  };
}

export function SettingsForm({ initial }: SettingsProps) {
  const [name, setName] = useState(initial.name);
  const [taxPct, setTaxPct] = useState(String(initial.taxPct));
  const [servicePct, setServicePct] = useState(String(initial.servicePct));
  const [accentHex, setAccentHex] = useState(initial.accentHex);
  const [occupancyGate, setOccupancyGate] = useState(initial.occupancyGate);
  const [responseTimeoutMinutes, setResponseTimeoutMinutes] = useState(
    String(initial.responseTimeoutMinutes),
  );
  const [retentionDays, setRetentionDays] = useState(String(initial.retentionDays));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        taxPct: Number(taxPct),
        servicePct: Number(servicePct),
        accentHex,
        occupancyGate,
        responseTimeoutMinutes: Number(responseTimeoutMinutes),
        retentionDays: Number(retentionDays),
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error ?? 'Failed to save settings');
      return;
    }
    setMessage('Settings saved.');
  }

  return (
    <form
      onSubmit={handleSave}
      className="max-w-xl space-y-4 rounded-card border border-border bg-surface p-6 shadow-sm"
    >
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-green-800">
          {message}
        </p>
      )}

      <div>
        <label className="block text-sm font-medium">Cafe Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium">GST / Tax %</label>
          <input
            type="number"
            step="0.5"
            value={taxPct}
            onChange={(e) => setTaxPct(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Service Charge %</label>
          <input
            type="number"
            step="0.5"
            value={servicePct}
            onChange={(e) => setServicePct(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium">Accent Colour (WCAG AA checked)</label>
        <input
          type="text"
          value={accentHex}
          onChange={(e) => setAccentHex(e.target.value)}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium">Table Occupancy Gate</label>
        <select
          value={occupancyGate}
          onChange={(e) => setOccupancyGate(e.target.value as 'open' | 'confirm' | 'code')}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
        >
          <option value="confirm">Confirm (flag new sessions in KDS)</option>
          <option value="open">Open (any valid QR)</option>
          <option value="code">Code (4-digit rotating counter code)</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium">Response Timeout (min)</label>
          <input
            type="number"
            min={1}
            max={30}
            value={responseTimeoutMinutes}
            onChange={(e) => setResponseTimeoutMinutes(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Retention (days)</label>
          <input
            type="number"
            min={7}
            max={365}
            value={retentionDays}
            onChange={(e) => setRetentionDays(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-border px-3 text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        className="min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink"
      >
        Save Settings
      </button>
    </form>
  );
}
