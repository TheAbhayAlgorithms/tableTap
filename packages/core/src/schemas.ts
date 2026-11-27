import { z } from 'zod';

export const OrderStatusSchema = z.enum([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'SERVED',
  'REJECTED',
  'CANCELLED_BY_CUSTOMER',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const RejectReasonSchema = z.enum([
  'Out of stock',
  'Kitchen closing',
  'Too busy',
  'Other',
]);
export type RejectReason = z.infer<typeof RejectReasonSchema>;

export const DelayReasonSchema = z.enum([
  'Rush',
  'Ingredient delay',
  'Equipment',
  'Other',
]);
export type DelayReason = z.infer<typeof DelayReasonSchema>;

export const StaffRoleSchema = z.enum(['owner', 'manager', 'kitchen', 'waiter']);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const DietTypeSchema = z.enum(['veg', 'non_veg', 'egg']);
export type DietType = z.infer<typeof DietTypeSchema>;

export const StationSchema = z.enum(['Bar', 'Kitchen', 'Bakery']);
export type Station = z.infer<typeof StationSchema>;

export const OccupancyGateSchema = z.enum(['open', 'confirm', 'code']);
export type OccupancyGate = z.infer<typeof OccupancyGateSchema>;

export const SessionStartInputSchema = z.object({
  tableSlug: z.string().min(1).max(64),
  token: z.string().min(8).max(256),
});

export const PlaceOrderItemInputSchema = z.object({
  itemId: z.string().uuid(),
  qty: z.number().int().min(1).max(50),
  modifierOptionIds: z.array(z.string().uuid()).max(20).default([]),
  note: z.string().max(200).optional(),
});

export const PlaceOrderInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  items: z.array(PlaceOrderItemInputSchema).min(1).max(50),
  customerNote: z.string().max(300).optional(),
  tableCode: z.string().regex(/^\d{4}$/).optional(),
});

export const TransitionOrderInputSchema = z.object({
  orderId: z.string().uuid(),
  toStatus: OrderStatusSchema,
  etaMinutes: z.number().int().min(1).max(120).optional(),
  rejectReason: RejectReasonSchema.optional(),
  rejectNote: z.string().max(240).optional(),
});

export const SetDelayInputSchema = z
  .object({
    orderId: z.string().uuid(),
    addMinutes: z.number().int().min(1).max(120).optional(),
    newEtaMinutes: z.number().int().min(1).max(180).optional(),
    reason: DelayReasonSchema,
  })
  .refine((v) => v.addMinutes !== undefined || v.newEtaMinutes !== undefined, {
    message: 'Either addMinutes or newEtaMinutes must be provided',
  });
