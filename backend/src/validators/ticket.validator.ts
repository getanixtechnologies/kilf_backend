import { z } from 'zod';

const TicketSaleStatusEnum = z.enum(['ACTIVE', 'INACTIVE']);

/** Ticket ID prefix: letters only, stored upper-case; "" or null clears it. */
const idPrefix = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => v === '' || /^[A-Z]{1,10}$/.test(v), 'idPrefix must be 1-10 letters (A-Z)')
  .transform((v) => v || null)
  .nullable()
  .optional();

/** Price before discount, shown struck through; null or "" removes the discount. */
const originalPrice = z
  .preprocess((v) => (v === '' ? null : v), z.coerce.number().positive().nullable())
  .optional();

/** Calendar days (YYYY-MM-DD) shown to buyers as the pass's valid dates; [] clears them. */
const validDates = z
  .array(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must be YYYY-MM-DD')
      .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date')
  )
  .max(60, 'Pick at most 60 dates')
  .transform((v) => [...new Set(v)].sort())
  .optional();

const passRuleFields = {
  idPrefix,
  validDates,
  originalPrice,
  gstRate: z.coerce.number().min(0).max(100).optional(),
  requiresDate: z.boolean().optional(),
  requiresShowSession: z.boolean().optional(),
  minAge: z.coerce.number().int().min(0).max(120).nullable().optional(),
  maxAge: z.coerce.number().int().min(0).max(120).nullable().optional(),
  multiDay: z.boolean().optional(),
  perks: z.array(z.string().min(1).max(200)).max(20).optional(),
  validityDays: z.coerce.number().int().min(1).max(60).nullable().optional(),
  allowReentry: z.boolean().optional(),
  showRemaining: z.boolean().optional(),
  /** GenZ registration type: sold only through the GenZ form. */
  isGenz: z.boolean().optional(),
};

export const createTicketSchema = z.object({
  body: z
    .object({
      festivalId: z.string().uuid().optional(),
      name: z.string().min(2).max(200),
      description: z.string().max(2000).optional(),
      price: z.coerce.number().nonnegative(),
      totalQuantity: z.coerce.number().int().positive(),
      salesStart: z.coerce.date(),
      salesEnd: z.coerce.date(),
      status: TicketSaleStatusEnum.optional(),
      ...passRuleFields,
    })
    .refine((d) => d.salesEnd > d.salesStart, {
      message: 'salesEnd must be after salesStart',
      path: ['salesEnd'],
    }),
});

export const updateTicketSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(2).max(200).optional(),
    description: z.string().max(2000).optional(),
    price: z.coerce.number().nonnegative().optional(),
    totalQuantity: z.coerce.number().int().positive().optional(),
    salesStart: z.coerce.date().optional(),
    salesEnd: z.coerce.date().optional(),
    status: TicketSaleStatusEnum.optional(),
    ...passRuleFields,
  }),
});

export const ticketIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const listTicketsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().optional(),
    festivalId: z.string().uuid().optional(),
    status: TicketSaleStatusEnum.optional(),
    search: z.string().optional(),
    genz: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  }),
});

export const updateTicketStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ status: TicketSaleStatusEnum }),
});

export const publicListTicketsSchema = z.object({
  query: z.object({
    festivalId: z.string().uuid().optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().optional(),
  }),
});

export const publicTicketIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
