import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import { buildPagination } from '../utils/apiResponse';
import { toCsv } from '../utils/csv';
import { createBooking, GenzDetails } from './booking.service';
import { listPublicTickets } from './ticket.service';
import { GENZ_CATEGORY_GROUPS, GENZ_CATEGORY_LABELS } from '../validators/genz.validator';

export interface GenzFilters {
  search?: string;
  ticketId?: string;
  category?: string;
  college?: string;
  status?: BookingStatus;
}

/** Everything the GenZ page needs to render the form: the registration types on sale and the categories. */
export async function getFormOptions() {
  const { items } = await listPublicTickets({ page: 1, limit: 100, genz: true });
  // Cheapest first, so the free type (if any) leads.
  const passes = [...items].sort((a, b) => Number(a.price) - Number(b.price));
  return { passes, categoryGroups: GENZ_CATEGORY_GROUPS };
}

/**
 * Registers someone from the GenZ form: a one-ticket booking of the chosen GenZ
 * pass plus the form details. Free passes are confirmed straight away; paid ones
 * come back PENDING_PAYMENT with the gateway's checkout data, exactly like
 * POST /api/bookings.
 */
export async function register(
  data: GenzDetails & { ticketId: string },
  guestId: string | null
) {
  const { ticketId, ...genz } = data;
  return createBooking(
    {
      ticketId,
      quantity: 1,
      customer: { name: genz.fullName, email: genz.email, phone: genz.phone },
      genz,
    },
    guestId
  );
}

const include = {
  ticket: { select: { id: true, name: true, price: true } },
  booking: {
    select: {
      id: true,
      bookingNumber: true,
      status: true,
      totalAmount: true,
      ticketInstances: { select: { ticketNumber: true, status: true } },
    },
  },
} as const;

function buildWhere({ search, ticketId, category, college, status }: GenzFilters): Prisma.GenzRegistrationWhereInput {
  return {
    ...(ticketId ? { ticketId } : {}),
    ...(category ? { categories: { has: category } } : {}),
    ...(college ? { college: { contains: college, mode: 'insensitive' } } : {}),
    ...(status ? { booking: { status } } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { email: { contains: search, mode: 'insensitive' } },
            { college: { contains: search, mode: 'insensitive' } },
            { booking: { bookingNumber: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

export async function list(params: GenzFilters & { page: number; limit: number }) {
  const where = buildWhere(params);
  const [items, total] = await Promise.all([
    prisma.genzRegistration.findMany({
      where,
      include,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    }),
    prisma.genzRegistration.count({ where }),
  ]);
  return { items, pagination: buildPagination(params.page, params.limit, total) };
}

export async function exportCsv(filters: GenzFilters) {
  const rows = await prisma.genzRegistration.findMany({
    where: buildWhere(filters),
    include,
    orderBy: { createdAt: 'desc' },
  });
  return toCsv(
    rows.map((r) => ({
      bookingNumber: r.booking.bookingNumber,
      status: r.booking.status,
      pass: r.ticket.name,
      amount: String(r.booking.totalAmount),
      fullName: r.fullName,
      phone: r.phone,
      email: r.email,
      course: r.course,
      college: r.college,
      categories: r.categories.map((c) => GENZ_CATEGORY_LABELS[c] ?? c).join('; '),
      createdAt: r.createdAt.toISOString(),
    })),
    ['bookingNumber', 'status', 'pass', 'amount', 'fullName', 'phone', 'email', 'course', 'college', 'categories', 'createdAt']
  );
}

export async function getById(id: string) {
  const registration = await prisma.genzRegistration.findUnique({ where: { id }, include });
  if (!registration) throw ApiError.notFound('Registration not found');
  return registration;
}
