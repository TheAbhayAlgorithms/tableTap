import { describe, expect, it } from 'vitest';
import {
  canSetDelay,
  computeOrderPricing,
  formatMinorCurrency,
  t,
  validateOrderTransition,
} from '../index';

describe('Order state machine', () => {
  it('allows kitchen to accept PLACED order with valid ETA', () => {
    const res = validateOrderTransition({
      from: 'PLACED',
      to: 'ACCEPTED',
      actorRole: 'kitchen',
      etaMinutes: 15,
    });
    expect(res.ok).toBe(true);
  });

  it('rejects ACCEPTED without ETA or out-of-range ETA', () => {
    expect(
      validateOrderTransition({ from: 'PLACED', to: 'ACCEPTED', actorRole: 'kitchen' }).ok,
    ).toBe(false);
    expect(
      validateOrderTransition({
        from: 'PLACED',
        to: 'ACCEPTED',
        actorRole: 'kitchen',
        etaMinutes: 121,
      }).ok,
    ).toBe(false);
  });

  it('rejects illegal jumps (e.g. PLACED -> READY)', () => {
    const res = validateOrderTransition({
      from: 'PLACED',
      to: 'READY',
      actorRole: 'kitchen',
    });
    expect(res.ok).toBe(false);
  });

  it('allows customer to cancel only while PLACED', () => {
    expect(
      validateOrderTransition({
        from: 'PLACED',
        to: 'CANCELLED_BY_CUSTOMER',
        actorRole: 'customer',
      }).ok,
    ).toBe(true);
    expect(
      validateOrderTransition({
        from: 'ACCEPTED',
        to: 'CANCELLED_BY_CUSTOMER',
        actorRole: 'customer',
      }).ok,
    ).toBe(false);
  });

  it('restricts delay flag to ACCEPTED or PREPARING', () => {
    expect(canSetDelay('ACCEPTED')).toBe(true);
    expect(canSetDelay('PREPARING')).toBe(true);
    expect(canSetDelay('PLACED')).toBe(false);
    expect(canSetDelay('READY')).toBe(false);
  });
});

describe('Pricing in integer minor units', () => {
  it('computes subtotal, tax, service, and total without floats', () => {
    const breakdown = computeOrderPricing(
      [
        { unitPriceMinor: 22000, modifierDeltasMinor: [4000, 3000], qty: 2 },
        { unitPriceMinor: 15000, modifierDeltasMinor: [], qty: 1 },
      ],
      5,
      0,
    );
    // (22000 + 7000)*2 + 15000 = 58000 + 15000 = 73000 paise (INR 730)
    expect(breakdown.subtotalMinor).toBe(73000);
    expect(breakdown.taxMinor).toBe(3650);
    expect(breakdown.serviceMinor).toBe(0);
    expect(breakdown.totalMinor).toBe(76650);
  });

  it('formats INR currency via Intl', () => {
    expect(formatMinorCurrency(22000, 'INR', 'en-IN')).toContain('220');
  });
});

describe('i18n dictionary', () => {
  it('interpolates variables in English and Hindi', () => {
    expect(t('en', 'tableChip', { label: 'T1' })).toBe('Table T1');
    expect(t('hi', 'tableChip', { label: 'T1' })).toBe('टेबल T1');
  });
});
