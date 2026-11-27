import type { OrderStatus, RejectReason } from './schemas';

const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ['ACCEPTED', 'REJECTED', 'CANCELLED_BY_CUSTOMER'],
  ACCEPTED: ['PREPARING'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  REJECTED: [],
  CANCELLED_BY_CUSTOMER: [],
};

export interface TransitionValidationInput {
  from: OrderStatus;
  to: OrderStatus;
  actorRole: 'customer' | 'kitchen' | 'manager' | 'owner' | 'waiter';
  etaMinutes?: number;
  rejectReason?: RejectReason;
}

export interface TransitionValidationResult {
  ok: boolean;
  error?: string;
}

/**
 * Mirrors the Postgres `transition_order` state machine rules for client/unit checks.
 * The database RPC remains the authoritative enforcement boundary.
 */
export function validateOrderTransition(
  input: TransitionValidationInput,
): TransitionValidationResult {
  const allowedTargets = ALLOWED_TRANSITIONS[input.from];
  if (!allowedTargets.includes(input.to)) {
    return {
      ok: false,
      error: `Illegal transition from ${input.from} to ${input.to}`,
    };
  }

  if (input.to === 'CANCELLED_BY_CUSTOMER') {
    if (input.actorRole !== 'customer') {
      return { ok: false, error: 'Only the customer can cancel via this transition' };
    }
    return { ok: true };
  }

  if (input.actorRole === 'customer') {
    return { ok: false, error: 'Customers cannot perform staff transitions' };
  }

  if (input.actorRole === 'waiter' && input.to !== 'SERVED') {
    return { ok: false, error: 'Waiters can only mark READY orders as SERVED' };
  }

  if (input.to === 'ACCEPTED') {
    if (
      input.etaMinutes === undefined ||
      !Number.isInteger(input.etaMinutes) ||
      input.etaMinutes < 1 ||
      input.etaMinutes > 120
    ) {
      return { ok: false, error: 'ACCEPTED requires integer etaMinutes between 1 and 120' };
    }
  }

  if (input.to === 'REJECTED' && !input.rejectReason) {
    return { ok: false, error: 'REJECTED requires a preset rejectReason' };
  }

  return { ok: true };
}

export function canSetDelay(status: OrderStatus): boolean {
  return status === 'ACCEPTED' || status === 'PREPARING';
}
