/**
 * KILF website: GenZ page registration.
 * Drop this file into the website frontend next to guestApi.ts (it reuses its
 * API_BASE_URL, ApiError and token handling, so a signed-in guest sees the
 * registration under "My bookings").
 *
 * Flow:
 *   1. getGenzOptions()  -> passes (the 3-4 registration types, free or paid) + category groups
 *   2. registerGenz(form) -> free pass: CONFIRMED straight away (ticket emailed)
 *                           paid pass: opens Razorpay Checkout, then verifies on the backend
 */

import { API_BASE_URL, ApiError, tokens } from './guestApi';

// ===================================================================
// Types (exactly what the backend returns)
// ===================================================================

export interface GenzPass {
  id: string;
  name: string;
  description: string | null;
  /** Decimal string, GST-exclusive. "0" = free. This is what the buyer pays (plus GST). */
  price: string;
  /** Price before discount (decimal string, GST-exclusive), to show struck through. null = no discount. */
  originalPrice: string | null;
  /** Whole percent off, e.g. 25. null = no discount. */
  discountPercent: number | null;
  /** Percent, decimal string. Total = price + price * gstRate / 100. */
  gstRate: string;
  perks: string[];
  /** null when the admin hides the remaining count */
  availableQuantity: number | null;
  salesEnd: string;
}

export interface GenzCategory {
  code: string;
  label: string;
}

export interface GenzCategoryGroup {
  /** COMPETE | TALENT_HUNT | ACADEMIC | LEARN | TEAM | VISIT */
  code: string;
  label: string;
  categories: GenzCategory[];
}

export interface GenzOptions {
  /** Cheapest first */
  passes: GenzPass[];
  categoryGroups: GenzCategoryGroup[];
}

export interface GenzRegistrationInput {
  /** GenzPass.id */
  ticketId: string;
  fullName: string;
  /** WhatsApp number; "98765 43210" or "+91 98765 43210" both work */
  phone: string;
  email: string;
  /** e.g. "BA English, 2nd year" */
  course: string;
  college: string;
  /** At least one GenzCategory.code */
  categories: string[];
  /** The "I agree to receive updates about KILF 2027 and to the event rules" box; must be true */
  consent: true;
}

export type GenzBookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'REFUNDED' | 'EXPIRED' | 'PAYMENT_REVIEW';

export interface GenzRegistrationResult {
  bookingNumber: string;
  status: GenzBookingStatus;
  /** Decimal string */
  totalAmount: string;
}

interface RegisterResponse {
  booking: GenzRegistrationResult & { id: string; subtotalAmount: string; gstAmount: string; currency: string };
  /** Present only while PENDING_PAYMENT (paid pass with Razorpay) */
  payment?: { keyId: string; orderId: string; amount: number; currency: string } | null;
}

// ===================================================================
// Helpers
// ===================================================================

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // Optional: links the registration to the signed-in guest account.
  if (tokens.access) headers.Authorization = `Bearer ${tokens.access}`;
  let res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (res.status === 401 && headers.Authorization) {
    // Expired guest token: registration does not need sign-in, so retry anonymously.
    delete headers.Authorization;
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body.data as T;
}

const withGst = (amount: number, gstRate: string | number) =>
  Math.round((amount + (amount * Number(gstRate)) / 100) * 100) / 100;

/** Price including GST, as a number of rupees. */
export function passTotal(pass: Pick<GenzPass, 'price' | 'gstRate'>): number {
  return withGst(Number(pass.price), pass.gstRate);
}

/**
 * Everything a price tag needs, GST included. Works for any ticket from
 * GET /api/tickets too (same fields). Example:
 *
 *   const p = priceTag(pass);
 *   p.isFree ? 'Free'
 *     : <>{p.original != null && <s>₹{p.original}</s>} <b>₹{p.now}</b>
 *          {p.percentOff != null && <span>{p.percentOff}% off</span>}</>
 */
export function priceTag(ticket: {
  price: string | number;
  originalPrice: string | number | null;
  discountPercent: number | null;
  gstRate: string | number;
}): { now: number; original: number | null; percentOff: number | null; isFree: boolean } {
  const now = withGst(Number(ticket.price), ticket.gstRate);
  const original = ticket.originalPrice != null ? withGst(Number(ticket.originalPrice), ticket.gstRate) : null;
  return { now, original, percentOff: ticket.discountPercent, isFree: now === 0 };
}

function loadRazorpay(): Promise<void> {
  if ((window as any).Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(s);
  });
}

// ===================================================================
// API calls
// ===================================================================

/** GET /api/genz/options */
export function getGenzOptions(): Promise<GenzOptions> {
  return call<GenzOptions>('/api/genz/options');
}

/**
 * POST /api/genz/register, plus Razorpay Checkout for paid passes.
 *
 * Resolves with status CONFIRMED when registered. Rejects with ApiError on
 * validation errors (err.fieldErrors keyed by field: fullName, phone, email,
 * course, college, categories, consent), 409 when sold out / already
 * registered, or Error('Payment cancelled') if the user closes Razorpay.
 */
export async function registerGenz(input: GenzRegistrationInput): Promise<GenzRegistrationResult> {
  const { booking, payment } = await call<RegisterResponse>('/api/genz/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });

  if (booking.status !== 'PENDING_PAYMENT' || !payment) return booking;

  await loadRazorpay();
  await new Promise<void>((resolve, reject) => {
    const rzp = new (window as any).Razorpay({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'KILF GenZ',
      description: booking.bookingNumber,
      prefill: { name: input.fullName, email: input.email, contact: input.phone },
      handler: () => resolve(),
      modal: { ondismiss: () => reject(new Error('Payment cancelled')) },
    });
    rzp.on('payment.failed', (r: any) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });

  // The backend re-checks with Razorpay; never trust the checkout callback alone.
  return confirmGenzPayment(booking.bookingNumber);
}

/** POST /api/bookings/:bookingNumber/confirm-payment — also use it to retry a check after a network error. */
export async function confirmGenzPayment(bookingNumber: string): Promise<GenzRegistrationResult> {
  const b = await call<GenzRegistrationResult>(`/api/bookings/${encodeURIComponent(bookingNumber)}/confirm-payment`, {
    method: 'POST',
  });
  return { bookingNumber: b.bookingNumber, status: b.status, totalAmount: b.totalAmount };
}
