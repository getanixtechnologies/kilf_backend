import { Router } from 'express';
import * as genzController from '../../controllers/genz.controller';
import { validate } from '../../middleware/validate';
import { optionalGuest } from '../../middleware/guestAuth';
import { bookingLimiter } from '../../middleware/rateLimiters';
import { registerGenzSchema } from '../../validators/genz.validator';

const router = Router();

/**
 * @openapi
 * /api/genz/options:
 *   get:
 *     tags: [GenZ]
 *     summary: Registration types on sale (free or paid) and the categories for the GenZ form
 *     responses:
 *       200: { description: "{ passes: Ticket[], categoryGroups: { code, label, categories: { code, label }[] }[] }" }
 */
router.get('/options', genzController.options);

/**
 * @openapi
 * /api/genz/register:
 *   post:
 *     tags: [GenZ]
 *     summary: Register on the GenZ page
 *     description: >
 *       Free passes are confirmed immediately (status CONFIRMED, ticket issued and emailed).
 *       Paid passes return status PENDING_PAYMENT and `payment` ({ keyId, orderId, amount, currency })
 *       to open Razorpay Checkout; afterwards call POST /api/bookings/{bookingNumber}/confirm-payment.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [ticketId, fullName, phone, email, course, college, categories, consent]
 *             properties:
 *               ticketId: { type: string, format: uuid, description: A pass id from GET /api/genz/options }
 *               fullName: { type: string, minLength: 2 }
 *               phone: { type: string, example: "9876543210", description: WhatsApp number; +91 prefix optional }
 *               email: { type: string, format: email }
 *               course: { type: string, example: "BA English, 2nd year" }
 *               college: { type: string }
 *               categories: { type: array, minItems: 1, items: { type: string, example: POETRY_SLAM } }
 *               consent: { type: boolean, enum: [true] }
 *     responses:
 *       201: { description: Registered (CONFIRMED) or awaiting payment (PENDING_PAYMENT) }
 *       400: { description: Validation failed or pass not on sale }
 *       404: { description: GenZ pass not found }
 *       409: { description: Sold out, or this email is already registered for the pass }
 */
router.post('/register', bookingLimiter, optionalGuest, validate(registerGenzSchema), genzController.register);

export default router;
