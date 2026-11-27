'use client';

import { create } from 'zustand';

export interface CartModifier {
  id: string;
  name: string;
  priceDeltaMinor: number;
}

export interface CartLine {
  key: string;
  itemId: string;
  name: string;
  unitPriceMinor: number;
  qty: number;
  modifiers: CartModifier[];
  note?: string;
}

interface CartState {
  lines: CartLine[];
  orderNote: string;
  pendingIdempotencyKey: string;
  addLine: (line: Omit<CartLine, 'key'>) => void;
  updateQty: (key: string, qty: number) => void;
  removeLine: (key: string) => void;
  setOrderNote: (note: string) => void;
  rotateIdempotencyKey: () => void;
  clearCart: () => void;
}

function makeLineKey(itemId: string, modifierIds: string[], note?: string): string {
  const sortedMods = [...modifierIds].sort().join(',');
  return `${itemId}::${sortedMods}::${(note ?? '').trim()}`;
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000';
}

export const useCartStore = create<CartState>((set) => ({
  lines: [],
  orderNote: '',
  pendingIdempotencyKey: newUuid(),
  addLine: (line) =>
    set((state) => {
      const key = makeLineKey(
        line.itemId,
        line.modifiers.map((m) => m.id),
        line.note,
      );
      const existing = state.lines.find((l) => l.key === key);
      if (existing) {
        return {
          lines: state.lines.map((l) =>
            l.key === key ? { ...l, qty: Math.min(50, l.qty + line.qty) } : l,
          ),
        };
      }
      return { lines: [...state.lines, { ...line, key }] };
    }),
  updateQty: (key, qty) =>
    set((state) => ({
      lines:
        qty <= 0
          ? state.lines.filter((l) => l.key !== key)
          : state.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(50, qty) } : l)),
    })),
  removeLine: (key) =>
    set((state) => ({ lines: state.lines.filter((l) => l.key !== key) })),
  setOrderNote: (orderNote) => set({ orderNote }),
  rotateIdempotencyKey: () => set({ pendingIdempotencyKey: newUuid() }),
  clearCart: () => set({ lines: [], orderNote: '', pendingIdempotencyKey: newUuid() }),
}));
