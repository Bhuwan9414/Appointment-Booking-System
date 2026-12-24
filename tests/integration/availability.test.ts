import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/db.js";
import { todayIn } from "../../src/utils/time.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

const hoursPath = "/api/businesses/me/working-hours";
const timeOffPath = "/api/businesses/me/time-off";
const monday = { weekday: 1, opensAt: "09:00", closesAt: "18:00" };
const friday = { weekday: 5, opensAt: "10:30", closesAt: "24:00" };

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function signInOwner(slug: string) {
  const agent = request.agent(app);
  await agent
    .post("/api/auth/register")
    .send({ name: slug, email: `${slug}@example.com`, password: "Sunny-Salon1" })
    .expect(201);
  return agent;
}

async function createProfile(slug: string, timeZone = "Asia/Kolkata") {
  const agent = await signInOwner(slug);
  await agent.post("/api/businesses/me").send({ name: slug, slug, timeZone }).expect(201);
  return agent;
}

/** Adds a 30-minute appointment directly, because the booking API does not exist yet. */
async function addAppointment(slug: string, customerName: string, startsAt: string) {
  const business = await prisma.business.findUniqueOrThrow({ where: { slug } });
  const service = await prisma.service.create({
    data: { businessId: business.id, name: "Haircut", durationMinutes: 30 },
  });
  const start = new Date(startsAt);
  await prisma.appointment.create({
    data: {
      businessId: business.id,
      serviceId: service.id,
      customerName,
      customerEmail: "customer@example.com",
      startsAt: start,
      endsAt: new Date(start.getTime() + 30 * 60 * 1000),
      idempotencyKey: randomUUID(),
    },
  });
}

async function cancelledCustomers() {
  const rows = await prisma.appointment.findMany({
    where: { status: "CANCELLED" },
    orderBy: { customerName: "asc" },
  });
  return rows.map((row) => row.customerName);
}

test("all routes require a login and an existing business", async () => {
  const guest = request(app);
  await guest.get(hoursPath).expect(401);
  await guest.put(hoursPath).send({ workingHours: [] }).expect(401);
  await guest.get(timeOffPath).expect(401);
  await guest.post(timeOffPath).send({ date: "2099-01-26" }).expect(401);
  await guest.delete(`${timeOffPath}/${randomUUID()}`).expect(401);

  const owner = await signInOwner("new-owner");
  await owner.get(hoursPath).expect(404);
  await owner.put(hoursPath).send({ workingHours: [] }).expect(404);
  await owner.get(timeOffPath).expect(404);
  await owner.post(timeOffPath).send({ date: "2099-01-26" }).expect(404);
  await owner.delete(`${timeOffPath}/${randomUUID()}`).expect(404);
});

describe("working hours", () => {
  test("saving replaces the whole week", async () => {
    const owner = await createProfile("my-salon");
    await owner.get(hoursPath).expect(200, { workingHours: [] });

    // Sent out of order, returned sorted by weekday.
    await owner
      .put(hoursPath)
      .send({ workingHours: [friday, monday] })
      .expect(200, { workingHours: [monday, friday] });

    // Monday is left out, so it is now closed.
    await owner
      .put(hoursPath)
      .send({ workingHours: [friday] })
      .expect(200);
    await owner.get(hoursPath).expect(200, { workingHours: [friday] });
  });

  test("two saves at the same time both succeed and one full week wins", async () => {
    const owner = await createProfile("my-salon");
    const weeks = [[monday], [monday, friday]];
    const results = await Promise.all(
      weeks.map((workingHours) => owner.put(hoursPath).send({ workingHours })),
    );
    expect(results.map((res) => res.status)).toEqual([200, 200]);

    const saved = await owner.get(hoursPath).expect(200);
    expect(weeks).toContainEqual(saved.body.workingHours);
  });

  test.each([
    ["closing before opening", [{ ...monday, closesAt: "08:00" }]],
    ["closing at the opening time", [{ ...monday, closesAt: "09:00" }]],
    ["the same weekday twice", [monday, monday]],
    ["an unknown weekday", [{ ...monday, weekday: 7 }]],
    ["a badly written time", [{ ...monday, opensAt: "9:00" }]],
    ["opening at 24:00", [{ ...monday, opensAt: "24:00", closesAt: "24:00" }]],
  ])("rejects %s and keeps the old schedule", async (_name, workingHours) => {
    const owner = await createProfile("my-salon");
    await owner
      .put(hoursPath)
      .send({ workingHours: [monday] })
      .expect(200);
    await owner.put(hoursPath).send({ workingHours }).expect(400);
    await owner.get(hoursPath).expect(200, { workingHours: [monday] });
  });
});

describe("time off", () => {
  test("owners can add, list and remove days off", async () => {
    const owner = await createProfile("my-salon");
    await owner.post(timeOffPath).send({ date: "2099-08-15" }).expect(201);
    const added = await owner
      .post(timeOffPath)
      .send({ date: "2099-01-26", reason: "Republic Day" })
      .expect(201);
    expect(added.body).toEqual({
      timeOff: { id: expect.any(String), date: "2099-01-26", reason: "Republic Day" },
      cancelledAppointments: 0,
    });

    const { timeOff } = added.body as { timeOff: { id: string } };
    const listed = await owner.get(timeOffPath).expect(200);
    expect(listed.body.timeOff).toMatchObject([
      { date: "2099-01-26" },
      { date: "2099-08-15", reason: null },
    ]);

    await owner.delete(`${timeOffPath}/${timeOff.id}`).expect(204);
    await owner.delete(`${timeOffPath}/${timeOff.id}`).expect(404);
  });

  test("rejects duplicate, past and invalid dates, but accepts today", async () => {
    const owner = await createProfile("my-salon");
    const today = todayIn("Asia/Kolkata");
    await owner.post(timeOffPath).send({ date: today }).expect(201);
    await owner.post(timeOffPath).send({ date: today }).expect(409);
    await owner.post(timeOffPath).send({ date: "2020-01-26" }).expect(400);
    await owner.post(timeOffPath).send({ date: "2099-02-30" }).expect(400);
    await owner.delete(`${timeOffPath}/not-an-id`).expect(400);
  });

  test.each([
    // The first and last moments of 26 January in each zone, written in UTC.
    ["Asia/Kolkata", "2099-01-25T18:30:00Z", "2099-01-26T18:00:00Z", "2099-01-26T18:30:00Z"],
    ["America/New_York", "2099-01-26T05:00:00Z", "2099-01-27T04:30:00Z", "2099-01-27T05:00:00Z"],
  ])("cancels only that local day's appointments in %s", async (zone, first, last, nextDay) => {
    const owner = await createProfile("my-salon", zone);
    await createProfile("other-salon", zone);
    await addAppointment("my-salon", "first", first);
    await addAppointment("my-salon", "last", last);
    await addAppointment("my-salon", "next day", nextDay);
    await addAppointment("other-salon", "other business", first);

    const res = await owner.post(timeOffPath).send({ date: "2099-01-26" }).expect(201);
    expect(res.body.cancelledAppointments).toBe(2);
    expect(await cancelledCustomers()).toEqual(["first", "last"]);

    // Reopening the day does not bring the appointments back.
    await owner.delete(`${timeOffPath}/${res.body.timeOff.id as string}`).expect(204);
    expect(await cancelledCustomers()).toEqual(["first", "last"]);
  });

  test("leaves an appointment that has already started alone", async () => {
    const owner = await createProfile("my-salon");
    await addAppointment("my-salon", "in progress", new Date(Date.now() - 1000).toISOString());
    const res = await owner
      .post(timeOffPath)
      .send({ date: todayIn("Asia/Kolkata") })
      .expect(201);
    expect(res.body.cancelledAppointments).toBe(0);
  });

  test("owners cannot see or remove another business's days off", async () => {
    const owner = await createProfile("my-salon");
    const other = await createProfile("other-salon");
    const added = await owner.post(timeOffPath).send({ date: "2099-01-26" }).expect(201);
    const { timeOff } = added.body as { timeOff: { id: string } };

    await other.get(timeOffPath).expect(200, { timeOff: [] });
    await other.delete(`${timeOffPath}/${timeOff.id}`).expect(404);
    const listed = await owner.get(timeOffPath).expect(200);
    expect(listed.body.timeOff).toHaveLength(1);
  });
});
