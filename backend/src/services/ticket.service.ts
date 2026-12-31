import { TicketSaleStatus } from '@prisma/client';
import * as ticketRepository from '../repositories/ticket.repository';
import { getFestival } from './festival.service';
import { ApiError } from '../utils/ApiError';
import { prisma } from '../config/prisma';
import { buildPagination } from '../utils/apiResponse';
import { reservedIdPrefixes } from '../utils/idGenerators';
import { env } from '../config/env';
import { toZonedDate } from '../utils/istDate';

export interface PassRules {
  gstRate: number;
  requiresDate: boolean;
  requiresShowSession: boolean;
  minAge: number | null;
  maxAge: number | null;
  multiDay: boolean;
  perks: string[];
  /** Event days admitted; null = 1, or every festival day for multiDay. */
  validityDays: number | null;
  allowReentry: boolean;
  /** Public site may show how many are left. */
  showRemaining: boolean;
  /** Letters in front of this ticket's ticket/booking numbers; null = default format. */
  idPrefix: string | null;
  /** GenZ registration type: sold only through the GenZ form. */
  isGenz: boolean;
  /** Price before discount, shown struck through on the website; null = no discount. */
  originalPrice: number | null;
  /** YYYY-MM-DD days the ticket admits, shown to buyers and enforced at check-in; [] = festival dates. */
  validDates: string[];
}

const toDbDates = (days: string[]) => days.map((d) => new Date(`${d}T00:00:00Z`));
const toIsoDays = (dates: Date[]) => dates.map((d) => d.toISOString().slice(0, 10));

function assertDiscount(price: number, originalPrice: number | null | undefined) {
  if (originalPrice != null && originalPrice <= price) {
    throw ApiError.badRequest(
      'Original price must be higher than the price. Clear the original price to remove the discount.'
    );
  }
}

/** Discount off the original price, in whole percent; null when there is no discount. */
export function discountPercent(price: unknown, originalPrice: unknown): number | null {
  const p = Number(price);
  const o = originalPrice == null ? NaN : Number(originalPrice);
  if (!(o > p)) return null;
  return Math.round(((o - p) / o) * 100);
}

function assertAgeRange(minAge?: number | null, maxAge?: number | null) {
  if (minAge != null && maxAge != null && minAge > maxAge) {
    throw ApiError.badRequest('minAge cannot be greater than maxAge');
  }
}

export interface ListTicketsParams {
  page: number;
  limit: number;
  festivalId?: string;
  status?: TicketSaleStatus;
  search?: string;
  genz?: boolean;
}

export async function listTickets(params: ListTicketsParams) {
  const skip = (params.page - 1) * params.limit;
  const { items, total } = await ticketRepository.findMany({
    festivalId: params.festivalId,
    status: params.status,
    search: params.search,
    isGenz: params.genz,
    skip,
    take: params.limit,
  });
  return { items, pagination: buildPagination(params.page, params.limit, total) };
}

export async function getTicket(id: string) {
  const ticket = await ticketRepository.findById(id);
  if (!ticket) throw ApiError.notFound('Ticket not found');
  return ticket;
}

export async function getTicketWithInventory(id: string) {
  const ticket = await getTicket(id);
  const { ticketsSold, revenue } = await ticketRepository.getTicketRevenue(id);
  const utilization = ticket.totalQuantity > 0 ? (ticketsSold / ticket.totalQuantity) * 100 : 0;
  return {
    ...ticket,
    ticketsSold,
    revenue,
    utilizationPercentage: Number(utilization.toFixed(2)),
  };
}

/** A prefix must not be a default format's or already used by another ticket. */
async function assertIdPrefixAvailable(idPrefix: string | null | undefined, ticketId?: string) {
  if (!idPrefix) return;
  if (reservedIdPrefixes().includes(idPrefix)) {
    throw ApiError.badRequest(`Ticket ID prefix ${idPrefix} is reserved for the default format`);
  }
  const other = await prisma.ticket.findUnique({ where: { idPrefix }, select: { id: true, name: true } });
  if (other && other.id !== ticketId) {
    throw ApiError.conflict(`Ticket ID prefix ${idPrefix} is already used by "${other.name}"`);
  }
}

/**
 * Creates the festival tickets attach to when none exists yet, so admins can
 * add tickets without a festival screen. Dates come from FESTIVAL_START_DATE /
 * FESTIVAL_END_DATE, else today for 5 days. Midnight IST is 18:30 UTC the day before.
 */
async function createDefaultFestival() {
  const istMidnight = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`);
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const startYmd = env.FESTIVAL_START_DATE ?? today;
  const startDate = istMidnight(startYmd);
  const endDate = env.FESTIVAL_END_DATE
    ? istMidnight(env.FESTIVAL_END_DATE)
    : new Date(startDate.getTime() + 4 * 24 * 3600 * 1000);
  return prisma.festival.create({
    data: {
      name: `KILF ${startYmd.slice(0, 4)}`,
      startDate,
      endDate,
      status: 'PUBLISHED',
      timezone: 'Asia/Kolkata',
    },
    select: { id: true },
  });
}

/** Uses the given festival, or falls back to the latest one (most recent start date). */
async function resolveFestivalId(festivalId?: string) {
  if (festivalId) {
    await getFestival(festivalId); // ensures festival exists
    return festivalId;
  }
  const latest = await prisma.festival.findFirst({ orderBy: { startDate: 'desc' }, select: { id: true } });
  return (latest ?? (await createDefaultFestival())).id;
}

export async function createTicket(data: {
  festivalId?: string;
  name: string;
  description?: string;
  price: number;
  totalQuantity: number;
  salesStart: Date;
  salesEnd: Date;
  status?: TicketSaleStatus;
} & Partial<PassRules>) {
  const festivalId = await resolveFestivalId(data.festivalId);
  assertAgeRange(data.minAge, data.maxAge);
  assertDiscount(data.price, data.originalPrice);
  await assertIdPrefixAvailable(data.idPrefix);

  return ticketRepository.create({
    festivalId,
    name: data.name,
    description: data.description,
    price: data.price,
    totalQuantity: data.totalQuantity,
    availableQuantity: data.totalQuantity,
    salesStart: data.salesStart,
    salesEnd: data.salesEnd,
    status: data.status ?? 'ACTIVE',
    gstRate: data.gstRate ?? 18,
    requiresDate: data.requiresDate ?? false,
    requiresShowSession: data.requiresShowSession ?? false,
    minAge: data.minAge ?? null,
    maxAge: data.maxAge ?? null,
    multiDay: data.multiDay ?? false,
    perks: data.perks ?? [],
    validityDays: data.validityDays ?? null,
    allowReentry: data.allowReentry ?? false,
    showRemaining: data.showRemaining ?? true,
    idPrefix: data.idPrefix ?? null,
    isGenz: data.isGenz ?? false,
    originalPrice: data.originalPrice ?? null,
    validDates: toDbDates(data.validDates ?? []),
  });
}

export async function updateTicket(
  id: string,
  data: Partial<{
    name: string;
    description: string;
    price: number;
    totalQuantity: number;
    salesStart: Date;
    salesEnd: Date;
    status: TicketSaleStatus;
  }> &
    Partial<PassRules>
) {
  const ticket = await getTicket(id);
  assertAgeRange(data.minAge ?? ticket.minAge, data.maxAge ?? ticket.maxAge);
  // Checked against the stored values too, so a price raised above the original price is caught.
  assertDiscount(
    data.price ?? Number(ticket.price),
    data.originalPrice !== undefined ? data.originalPrice : ticket.originalPrice == null ? null : Number(ticket.originalPrice)
  );
  if (data.idPrefix !== undefined && data.idPrefix !== ticket.idPrefix) {
    await assertIdPrefixAvailable(data.idPrefix, id);
    // Issued numbers already carry the old prefix; changing it would split one ticket type across two.
    const issued = await prisma.ticketInstance.count({ where: { ticketId: id } });
    if (issued > 0) {
      throw ApiError.badRequest('Ticket ID prefix cannot be changed after tickets have been issued');
    }
  }
  const updateData: Record<string, unknown> = { ...data };
  if (data.validDates !== undefined) updateData.validDates = toDbDates(data.validDates);

  if (data.totalQuantity !== undefined && data.totalQuantity !== ticket.totalQuantity) {
    const sold = ticket.totalQuantity - ticket.availableQuantity;
    const newAvailable = data.totalQuantity - sold;
    if (newAvailable < 0) {
      throw ApiError.badRequest(
        `Cannot reduce total quantity below the ${sold} tickets already sold`
      );
    }
    updateData.availableQuantity = newAvailable;
  }

  return ticketRepository.update(id, updateData);
}

export async function deleteTicket(id: string) {
  const ticket = await getTicket(id);
  const sold = ticket.totalQuantity - ticket.availableQuantity;
  if (sold > 0) {
    throw ApiError.conflict('Cannot delete a ticket that already has bookings');
  }
  return ticketRepository.remove(id);
}

export async function updateStatus(id: string, status: TicketSaleStatus) {
  await getTicket(id);
  return ticketRepository.update(id, { status });
}

// ---- Public ----

export async function listPublicTickets(params: { page: number; limit: number; festivalId?: string; genz?: boolean }) {
  const skip = (params.page - 1) * params.limit;
  const now = new Date();
  const { items, total } = await ticketRepository.findMany({
    festivalId: params.festivalId,
    status: 'ACTIVE',
    // GenZ passes are only listed on the GenZ page.
    isGenz: params.genz ?? false,
    skip,
    take: params.limit,
  });

  const available = items.filter(
    (t) => t.salesStart <= now && t.salesEnd >= now && t.availableQuantity > 0
  );

  return {
    items: available.map(toPublicTicketDto),
    pagination: buildPagination(params.page, params.limit, total),
  };
}

export async function getPublicTicket(id: string) {
  const ticket = await getTicket(id);
  const now = new Date();
  if (
    ticket.status !== 'ACTIVE' ||
    ticket.salesStart > now ||
    ticket.salesEnd < now ||
    ticket.availableQuantity <= 0
  ) {
    throw ApiError.notFound('Ticket not currently available for sale');
  }
  return toPublicTicketDto(ticket);
}

function toPublicTicketDto(ticket: Awaited<ReturnType<typeof ticketRepository.findById>>) {
  if (!ticket) throw ApiError.notFound('Ticket not found');
  return {
    id: ticket.id,
    festivalId: ticket.festivalId,
    name: ticket.name,
    description: ticket.description,
    price: ticket.price,
    // Shown struck through next to price; null when there is no discount.
    originalPrice: discountPercent(ticket.price, ticket.originalPrice) != null ? ticket.originalPrice : null,
    discountPercent: discountPercent(ticket.price, ticket.originalPrice),
    showRemaining: ticket.showRemaining,
    // Left out entirely when hidden, so the count can't be read from the API either.
    availableQuantity: ticket.showRemaining ? ticket.availableQuantity : null,
    salesStart: ticket.salesStart,
    salesEnd: ticket.salesEnd,
    gstRate: ticket.gstRate,
    requiresDate: ticket.requiresDate,
    requiresShowSession: ticket.requiresShowSession,
    minAge: ticket.minAge,
    maxAge: ticket.maxAge,
    multiDay: ticket.multiDay,
    perks: ticket.perks,
    validityDays: ticket.validityDays,
    allowReentry: ticket.allowReentry,
    isGenz: ticket.isGenz,
    /** Admin-picked valid dates (YYYY-MM-DD, sorted); [] = none set. */
    validDates: toIsoDays(ticket.validDates),
    validity: publicValidity(ticket),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export interface PublicValidity {
  /** Event days the ticket admits. */
  days: number;
  /** Admits every day of the festival. */
  allFestivalDays: boolean;
  /** Where the window starts: festival day 1, the day the buyer picks, or the buyer's show date. */
  startsOn: 'FESTIVAL_START' | 'CHOSEN_DAY' | 'SHOW_DATE';
  /** Calendar window (YYYY-MM-DD, festival timezone); only known when startsOn is FESTIVAL_START. Admin-picked dates win. */
  firstDay: string | null;
  lastDay: string | null;
  /** Can be scanned in more than once on the same day. */
  reentry: boolean;
}

/** Buyer-facing summary of when a ticket admits entry. Mirrors `validityWindow` in checkin.service. */
export function publicValidity(ticket: {
  multiDay: boolean;
  validityDays: number | null;
  requiresDate: boolean;
  requiresShowSession: boolean;
  allowReentry: boolean;
  validDates: Date[];
  festival: { startDate: Date; endDate: Date; timezone: string };
}): PublicValidity {
  const { timezone } = ticket.festival;
  const festivalFirst = toZonedDate(ticket.festival.startDate, timezone);
  const festivalLast = toZonedDate(ticket.festival.endDate, timezone);
  const festivalDays = Math.round((festivalLast.getTime() - festivalFirst.getTime()) / DAY_MS) + 1;

  const startsOn: PublicValidity['startsOn'] = ticket.requiresDate
    ? 'CHOSEN_DAY'
    : !ticket.multiDay && ticket.requiresShowSession
      ? 'SHOW_DATE'
      : 'FESTIVAL_START';
  let days = Math.max(ticket.validityDays ?? (ticket.multiDay ? festivalDays : 1), 1);

  let firstDay: string | null = null;
  let lastDay: string | null = null;
  if (startsOn === 'FESTIVAL_START') {
    // Check-in never admits past the festival's last day.
    days = Math.min(days, festivalDays);
    firstDay = isoDay(festivalFirst);
    lastDay = isoDay(new Date(festivalFirst.getTime() + (days - 1) * DAY_MS));
    if (ticket.validDates.length > 0) {
      // Admin-picked dates replace the festival's dates at the gate.
      const picked = toIsoDays(ticket.validDates).sort();
      firstDay = picked[0];
      lastDay = picked[picked.length - 1];
      days = ticket.multiDay || (ticket.validityDays ?? 1) > 1 ? picked.length : 1;
    }
  }

  return {
    days,
    allFestivalDays: startsOn === 'FESTIVAL_START' && days >= festivalDays,
    startsOn,
    firstDay,
    lastDay,
    reentry: ticket.allowReentry,
  };
}

export async function archiveTicket(id: string) {
  await getTicket(id);
  return ticketRepository.update(id, { archivedAt: new Date(), status: 'INACTIVE' });
}
