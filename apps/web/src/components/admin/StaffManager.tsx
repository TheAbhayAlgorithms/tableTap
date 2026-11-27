'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface StaffRow {
  id: string;
  role: string;
  display_name: string;
  active: boolean;
  created_at: string;
}

export function StaffManager({
  initialStaff,
  currentUserId,
}: {
  initialStaff: StaffRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [staff, setStaff] = useState<StaffRow[]>(initialStaff);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'kitchen' | 'waiter' | 'manager'>('kitchen');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          displayName,
          role,
          pin: pin.trim() ? pin.trim() : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; staff?: StaffRow };
      if (!res.ok || !data.staff) {
        setError(data.error ?? 'Failed to invite staff');
        return;
      }
      setStaff((prev) => [...prev.filter((s) => s.id !== data.staff!.id), data.staff!]);
      setEmail('');
      setDisplayName('');
      setPin('');
      setSuccess(`Invited ${data.staff.display_name} (${data.staff.role}).`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(row: StaffRow) {
    setError(null);
    const res = await fetch(`/api/staff/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !row.active }),
    });
    const data = (await res.json()) as { error?: string; staff?: StaffRow };
    if (!res.ok || !data.staff) {
      setError(data.error ?? 'Failed to update staff');
      return;
    }
    setStaff((prev) => prev.map((s) => (s.id === row.id ? { ...s, active: data.staff!.active } : s)));
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleInvite}
        className="rounded-card border border-border bg-surface p-5 shadow-sm"
      >
        <h3 className="font-display text-lg font-semibold text-ink">Invite Staff Member</h3>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="mt-2 text-sm text-green-800">
            {success}
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="email"
            placeholder="staff@cafe.test"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <input
            type="text"
            placeholder="Display Name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
            required
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'kitchen' | 'waiter' | 'manager')}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          >
            <option value="kitchen">Kitchen</option>
            <option value="waiter">Waiter</option>
            <option value="manager">Manager</option>
          </select>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{4,6}"
            maxLength={6}
            placeholder="Optional PIN (4-6 digits)"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            className="min-h-[44px] rounded-xl border border-border bg-surface px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-4 min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink disabled:opacity-50"
        >
          {submitting ? 'Inviting…' : 'Invite Staff'}
        </button>
      </form>

      <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-xs uppercase text-ink-muted">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {staff.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 font-medium text-ink">{row.display_name}</td>
                <td className="px-4 py-3 capitalize text-ink-muted">{row.role}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      row.active ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'
                    }`}
                  >
                    {row.active ? 'Active' : 'Revoked'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {row.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => toggleActive(row)}
                      className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                    >
                      {row.active ? 'Revoke' : 'Restore'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
