import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import { authHeader, createAdmin, createFestival, createTicket } from '../utils/factories';

const app = createApp();

const form = {
  fullName: 'Anu Menon',
  phone: '+91 98765 43210',
  email: 'Anu@Example.com',
  course: 'BA English, 2nd year',
  college: 'SN College, Kollam',
  categories: ['POETRY_SLAM', 'AI_WORKSHOPS', 'POETRY_SLAM'],
  consent: true,
};

async function setup() {
  const festival = await createFestival();
  const free = await createTicket(festival.id, { name: 'GenZ Free', price: 0, isGenz: true });
  const paid = await createTicket(festival.id, { name: 'GenZ Plus', price: 199, isGenz: true });
  const normal = await createTicket(festival.id, { name: 'Day Pass', price: 500 });
  return { festival, free, paid, normal };
}

describe('GenZ registration', () => {
  it('lists only GenZ passes (cheapest first) with the categories', async () => {
    const { free, paid } = await setup();
    const res = await request(app).get('/api/genz/options');
    expect(res.status).toBe(200);
    expect(res.body.data.passes.map((p: { id: string }) => p.id)).toEqual([free.id, paid.id]);
    expect(res.body.data.categoryGroups.map((g: { code: string }) => g.code)).toEqual([
      'COMPETE',
      'TALENT_HUNT',
      'ACADEMIC',
      'LEARN',
      'TEAM',
      'VISIT',
    ]);

    // ...and they stay off the normal ticket list.
    const tickets = await request(app).get('/api/tickets');
    expect(tickets.body.data.map((t: { name: string }) => t.name)).toEqual(['Day Pass']);
  });

  it('confirms a free registration and stores the form details', async () => {
    const { free } = await setup();
    const res = await request(app).post('/api/genz/register').send({ ...form, ticketId: free.id });
    expect(res.status).toBe(201);
    expect(res.body.data.booking.status).toBe('CONFIRMED');
    expect(res.body.data.payment).toBeUndefined();

    const reg = await prisma.genzRegistration.findFirstOrThrow({ include: { booking: { include: { ticketInstances: true } } } });
    expect(reg).toMatchObject({
      phone: '9876543210',
      email: 'anu@example.com',
      college: 'SN College, Kollam',
      categories: ['POETRY_SLAM', 'AI_WORKSHOPS'],
    });
    expect(reg.booking.ticketInstances).toHaveLength(1);
  });

  it('charges a paid registration through the payment provider', async () => {
    const { paid } = await setup();
    const res = await request(app).post('/api/genz/register').send({ ...form, ticketId: paid.id });
    expect(res.status).toBe(201);
    // Mock provider settles synchronously.
    expect(res.body.data.booking.status).toBe('CONFIRMED');
    expect(Number(res.body.data.booking.totalAmount)).toBe(199);
  });

  it('rejects a second registration for the same pass and email', async () => {
    const { free } = await setup();
    await request(app).post('/api/genz/register').send({ ...form, ticketId: free.id });
    const res = await request(app)
      .post('/api/genz/register')
      .send({ ...form, email: 'anu@example.com', ticketId: free.id });
    expect(res.status).toBe(409);
  });

  it('keeps GenZ and normal tickets apart', async () => {
    const { free, normal } = await setup();
    const viaGenz = await request(app).post('/api/genz/register').send({ ...form, ticketId: normal.id });
    expect(viaGenz.status).toBe(404);

    const viaBookings = await request(app)
      .post('/api/bookings')
      .send({ ticketId: free.id, quantity: 1, customer: { name: 'Anu', email: 'anu@example.com' } });
    expect(viaBookings.status).toBe(400);
  });

  it('validates the form', async () => {
    const { free } = await setup();
    for (const bad of [
      { consent: false },
      { categories: [] },
      { categories: ['NOPE'] },
      { phone: '12345' },
      { email: 'nope' },
      { college: '' },
      { course: '' },
    ]) {
      const res = await request(app).post('/api/genz/register').send({ ...form, ...bad, ticketId: free.id });
      expect(res.status).toBe(400);
    }
  });

  it('lets admins list, filter and export registrations', async () => {
    const { free } = await setup();
    await request(app).post('/api/genz/register').send({ ...form, ticketId: free.id });
    await request(app)
      .post('/api/genz/register')
      .send({ ...form, email: 'b@example.com', categories: ['VOLUNTEER'], ticketId: free.id });

    const { token } = await createAdmin();
    const list = await request(app).get('/api/admin/genz?category=VOLUNTEER').set(authHeader(token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ email: 'b@example.com', ticket: { name: 'GenZ Free' } });

    const csv = await request(app).get('/api/admin/genz/export').set(authHeader(token));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Poetry Slam; AI workshops');
  });
});
