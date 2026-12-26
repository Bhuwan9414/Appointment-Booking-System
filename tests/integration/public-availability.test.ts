import { randomUUID } from "node:crypto";
import { jest } from "@jest/globals";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/db.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);
afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(disconnectDatabase);

const url = "/api/public/businesses/my-salon/availability";
const monday = "2030-01-07";

async function setupSalon(
  timeZone = "Asia/Kolkata",
  weekday = 1,
  opensAtMinutes = 600,
  closesAtMinutes = 720,
) {
  const business = await prisma.business.create({
    data: {
      name: "My Salon",
      slug: "my-salon",
      timeZone,
      owner: { create: { name: "Owner", email: "owner@example.com", passwordHash: "unused" } },
      workingHours: { create: { weekday, opensAtMinutes, closesAtMinutes } },
    },
  });
  const service = await prisma.service.create({
    data: { businessId: business.id, name: "Haircut", durationMinutes: 45 },
  });
  return { businessId: business.id, serviceId: service.id };
}

test("public slots respect other services' bookings and expose only the available starts", async () => {
  const { businessId, serviceId } = await setupSalon();
  const trim = await prisma.service.create({
    data: { businessId, name: "Beard trim", durationMinutes: 30 },
  });
  // 05:30 UTC is 11:00 at the salon.
  const booking = await prisma.appointment.create({
    data: {
      businessId,
      serviceId: trim.id,
      customerName: "Customer",
      customerEmail: "private@example.com",
      startsAt: new Date("2030-01-07T05:30Z"),
      endsAt: new Date("2030-01-07T06:00Z"),
      idempotencyKey: randomUUID(),
    },
  });
  const query = { serviceId, date: monday };
  await request(app)
    .get(url)
    .query(query)
    .expect(200, {
      date: monday,
      timeZone: "Asia/Kolkata",
      slots: ["2030-01-07T10:00:00+05:30", "2030-01-07T10:15:00+05:30"],
    });

  await prisma.appointment.update({
    where: { id: booking.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  const reopened = await request(app).get(url).query(query).expect(200);
  expect(reopened.body.slots).toHaveLength(6);
  expect(reopened.body.slots).toContain("2030-01-07T11:15:00+05:30");
});

test("closed weekdays, time off and past dates have no available starts", async () => {
  const { businessId, serviceId } = await setupSalon();
  await prisma.timeOff.create({
    data: { businessId, date: new Date(monday), reason: "Private closure" },
  });
  for (const date of [monday, "2030-01-08", "2020-01-06"]) {
    await request(app)
      .get(url)
      .query({ serviceId, date })
      .expect(200, { date, timeZone: "Asia/Kolkata", slots: [] });
  }
});

test("today's remaining slots stay aligned with local opening, even across UTC midnight", async () => {
  const { serviceId } = await setupSalon("Asia/Kolkata", 1, 0, 90);
  // Sunday in UTC, Monday at 00:07 at the salon.
  jest.spyOn(Date, "now").mockReturnValue(Date.parse("2030-01-06T18:37:00Z"));
  await request(app)
    .get(url)
    .query({ serviceId, date: monday })
    .expect(200, {
      date: monday,
      timeZone: "Asia/Kolkata",
      slots: [
        "2030-01-07T00:15:00+05:30",
        "2030-01-07T00:30:00+05:30",
        "2030-01-07T00:45:00+05:30",
      ],
    });
});

test("24:00 allows a service that finishes exactly at next local midnight", async () => {
  const { serviceId } = await setupSalon("Asia/Kolkata", 1, 1395, 1440);
  await request(app)
    .get(url)
    .query({ serviceId, date: monday })
    .expect(200, {
      date: monday,
      timeZone: "Asia/Kolkata",
      slots: ["2030-01-07T23:15:00+05:30"],
    });
});

test("spring skips the missing hour and autumn distinguishes the two 01:00 starts", async () => {
  const { serviceId } = await setupSalon("America/New_York", 0, 60, 240);
  const spring = await request(app).get(url).query({ serviceId, date: "2030-03-10" }).expect(200);
  expect(spring.body.slots).toHaveLength(6);
  expect(spring.body.slots[4]).toBe("2030-03-10T03:00:00-04:00");
  const autumn = await request(app).get(url).query({ serviceId, date: "2030-11-03" }).expect(200);
  expect(autumn.body.slots).toHaveLength(14);
  expect(autumn.body.slots[0]).toBe("2030-11-03T01:00:00-04:00");
  expect(autumn.body.slots[4]).toBe("2030-11-03T01:00:00-05:00");
});

test("rejects bad input and hides inactive or unrelated services", async () => {
  const { serviceId } = await setupSalon();
  await request(app).get(url).query({ serviceId, date: "2030-02-30" }).expect(400);
  await request(app).get(url).query({ serviceId: "bad-id", date: monday }).expect(400);
  await request(app).get(url).query({ serviceId: randomUUID(), date: monday }).expect(404);
  await request(app)
    .get("/api/public/businesses/other/availability")
    .query({ serviceId, date: monday })
    .expect(404);
  await prisma.service.update({ where: { id: serviceId }, data: { isActive: false } });
  await request(app).get(url).query({ serviceId, date: monday }).expect(404);
});
