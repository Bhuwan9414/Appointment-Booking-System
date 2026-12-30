import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/db.js";
import { createTimeOff } from "../../src/modules/availability/availability.service.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

const path = "/api/public/businesses/my-salon";
const monday = "2030-01-07";

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function setupSalon() {
  const business = await prisma.business.create({
    data: {
      name: "My Salon",
      slug: "my-salon",
      timeZone: "Asia/Kolkata",
      owner: { create: { name: "Owner", email: "owner@example.com", passwordHash: "unused" } },
      workingHours: { create: { weekday: 1, opensAtMinutes: 600, closesAtMinutes: 720 } },
    },
  });
  const service = await prisma.service.create({
    data: { businessId: business.id, name: "Haircut", durationMinutes: 45 },
  });
  return {
    serviceId: service.id,
    startsAt: "2030-01-07T10:00:00+05:30",
    customerName: "Priya",
    customerEmail: "priya@example.com",
    customerPhone: "+91 98765 43210",
    idempotencyKey: randomUUID(),
  };
}

function book(body: object) {
  return request(app)
    .post(path + "/appointments")
    .send(body);
}

test("a guest can choose a returned slot and get a private confirmation with a server-calculated end", async () => {
  const body = await setupSalon();
  const slots = () =>
    request(app)
      .get(path + "/availability")
      .query({ date: monday, serviceId: body.serviceId })
      .expect(200);
  const available = await slots();
  expect(available.body.slots[0]).toBe(body.startsAt);
  const saved = await book(body).expect(201);
  expect(saved.body).toEqual({
    appointment: {
      id: expect.any(String),
      status: "CONFIRMED",
      serviceId: body.serviceId,
      startsAt: "2030-01-07T04:30:00.000Z",
      endsAt: "2030-01-07T05:15:00.000Z",
    },
  });
  const row = await prisma.appointment.findFirstOrThrow();
  expect(row.customerEmail).toBe(body.customerEmail);
  expect(row.customerPhone).toBe(body.customerPhone);
  expect((await slots()).body.slots).toEqual([
    "2030-01-07T10:45:00+05:30",
    "2030-01-07T11:00:00+05:30",
    "2030-01-07T11:15:00+05:30",
  ]);
  await book({
    ...body,
    startsAt: "2030-01-07T10:45:00+05:30",
    idempotencyKey: randomUUID(),
  }).expect(201);
});

test("a retry still finds the saved appointment after a service is deactivated", async () => {
  const body = await setupSalon();
  const first = await book(body).expect(201);
  await prisma.service.update({ where: { id: body.serviceId }, data: { isActive: false } });
  await book({ ...body, startsAt: "2030-01-07T04:30:00Z" }).expect(200, first.body);
  await book({ ...body, customerEmail: "other@example.com" }).expect(409);
  await book({ ...body, startsAt: "2030-01-07T11:00:00+05:30" }).expect(409);
  await book({ ...body, idempotencyKey: randomUUID() }).expect(404);
  expect(await prisma.appointment.count()).toBe(1);
});

test("simultaneous copies of the same request receive the same appointment ID", async () => {
  const body = await setupSalon();
  const results = await Promise.all([book(body), book(body)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
  expect(results[0]?.body).toEqual(results[1]?.body);
  expect(await prisma.appointment.count()).toBe(1);
});

test.each(["10:00", "10:15"])(
  "only one competing customer wins when the second starts at %s",
  async (time) => {
    const body = await setupSalon();
    const second = {
      ...body,
      customerName: "Rahul",
      customerEmail: "rahul@example.com",
      idempotencyKey: randomUUID(),
      startsAt: `${monday}T${time}:00+05:30`,
    };
    const results = await Promise.all([book(body), book(second)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.appointment.count()).toBe(1);
  },
);

test("a closure racing a booking leaves no confirmed appointment on the closed day", async () => {
  const body = await setupSalon();
  const business = await prisma.business.findUniqueOrThrow({ where: { slug: "my-salon" } });
  const [result, closure] = await Promise.all([
    book(body),
    createTimeOff(business.ownerId, { date: monday, cancelAppointmentIds: [] }),
  ]);

  // Either the closure wins, or it cancels the booking that just succeeded.
  expect([201, 409]).toContain(result.status);
  expect(closure.cancelledAppointments).toBe(result.status === 201 ? 1 : 0);
  expect(await prisma.appointment.count({ where: { status: "CONFIRMED" } })).toBe(0);
});

test("rejects malformed contact details, missing keys, ambiguous timestamps and client-supplied end times", async () => {
  const body = await setupSalon();
  for (const invalid of [
    { customerName: " " },
    { customerEmail: "invalid" },
    { customerPhone: "1234" },
    { idempotencyKey: undefined },
    { startsAt: "2030-01-07T10:00:00" },
    { startsAt: "2030-02-30T10:00:00Z" },
    { endsAt: "2030-01-07T12:00:00Z" },
  ]) {
    await book({ ...body, ...invalid }).expect(400);
  }
  expect(await prisma.appointment.count()).toBe(0);
});

test("a slot must still fit the local schedule and the active service at submission", async () => {
  const body = await setupSalon();
  for (const startsAt of [
    "2030-01-07T10:07:00+05:30",
    "2030-01-07T11:30:00+05:30",
    "2030-01-08T10:00:00+05:30",
    "2020-01-06T10:00:00+05:30",
  ]) {
    await book({ ...body, startsAt }).expect(409);
  }
  await request(app)
    .post("/api/public/businesses/another-salon/appointments")
    .send(body)
    .expect(404);
  const { businessId } = await prisma.service.findUniqueOrThrow({ where: { id: body.serviceId } });
  await prisma.timeOff.create({ data: { businessId, date: new Date(monday) } });
  await book(body).expect(409);
  expect(await prisma.appointment.count()).toBe(0);
});

test("a UTC start on Sunday can be Monday at the business", async () => {
  const body = await setupSalon();
  await prisma.workingHours.updateMany({ data: { opensAtMinutes: 0, closesAtMinutes: 60 } });
  await book({ ...body, customerPhone: undefined, startsAt: "2030-01-06T18:30:00Z" }).expect(201);
  expect((await prisma.appointment.findFirstOrThrow()).customerPhone).toBeNull();
});
