export interface PricedLineItem {
  unitPriceMinor: number;
  modifierDeltasMinor: number[];
  qty: number;
}

export interface OrderPricingBreakdown {
  subtotalMinor: number;
  taxMinor: number;
  serviceMinor: number;
  totalMinor: number;
}

/**
 * Computes order totals strictly in integer minor units (e.g., paise or cents).
 */
export function computeOrderPricing(
  items: readonly PricedLineItem[],
  taxPct: number,
  servicePct: number,
): OrderPricingBreakdown {
  let subtotalMinor = 0;

  for (const item of items) {
    if (!Number.isInteger(item.unitPriceMinor) || item.unitPriceMinor < 0) {
      throw new Error('unitPriceMinor must be a non-negative integer');
    }
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      throw new Error('qty must be a positive integer');
    }

    const modifiersSum = item.modifierDeltasMinor.reduce((acc, delta) => {
      if (!Number.isInteger(delta)) {
        throw new Error('modifier delta must be an integer');
      }
      return acc + delta;
    }, 0);

    const lineUnitTotal = Math.max(0, item.unitPriceMinor + modifiersSum);
    subtotalMinor += lineUnitTotal * item.qty;
  }

  const taxMinor = Math.round((subtotalMinor * taxPct) / 100);
  const serviceMinor = Math.round((subtotalMinor * servicePct) / 100);
  const totalMinor = subtotalMinor + taxMinor + serviceMinor;

  return {
    subtotalMinor,
    taxMinor,
    serviceMinor,
    totalMinor,
  };
}

export function formatMinorCurrency(
  amountMinor: number,
  currency = 'INR',
  locale = 'en-IN',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}
