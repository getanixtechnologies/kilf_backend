import { BookingStatus } from '@prisma/client';
import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { getPaginationParams } from '../utils/pagination';
import * as genzService from '../services/genz.service';

// ---- Public ----

export const options = asyncHandler(async (_req: Request, res: Response) => {
  const result = await genzService.getFormOptions();
  return sendSuccess(res, result, 'GenZ registration options fetched');
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  // `consent` is validated (must be true) and recorded as consentAt; it is not stored as a field.
  const { ticketId, fullName, phone, email, course, college, categories } = req.body;
  const { booking, payment } = await genzService.register(
    { ticketId, fullName, phone, email, course, college, categories },
    req.guest?.id ?? null
  );
  return sendSuccess(
    res,
    {
      booking: {
        id: booking!.id,
        bookingNumber: booking!.bookingNumber,
        status: booking!.status,
        subtotalAmount: booking!.subtotalAmount,
        gstAmount: booking!.gstAmount,
        totalAmount: booking!.totalAmount,
        currency: booking!.currency,
      },
      // Only while PENDING_PAYMENT: Razorpay checkout data { keyId, orderId, amount, currency }.
      // After checkout, call POST /api/bookings/{bookingNumber}/confirm-payment.
      ...(booking!.status === 'PENDING_PAYMENT' ? { payment: payment?.raw ?? null } : {}),
    },
    booking!.status === 'CONFIRMED' ? "You're registered!" : 'Registration created, complete payment to confirm',
    201
  );
});

// ---- Admin ----

function filtersFrom(req: Request) {
  const { search, ticketId, category, college, status } = req.query as Record<string, string | undefined>;
  return { search, ticketId, category, college, status: status as BookingStatus | undefined };
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit } = getPaginationParams(req);
  const result = await genzService.list({ page, limit, ...filtersFrom(req) });
  return sendSuccess(res, result.items, 'GenZ registrations fetched', 200, result.pagination);
});

export const exportCsv = asyncHandler(async (req: Request, res: Response) => {
  const csv = await genzService.exportCsv(filtersFrom(req));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="genz-registrations.csv"');
  return res.status(200).send(csv);
});

export const getOne = asyncHandler(async (req: Request, res: Response) => {
  const result = await genzService.getById(req.params.id);
  return sendSuccess(res, result, 'GenZ registration fetched');
});
