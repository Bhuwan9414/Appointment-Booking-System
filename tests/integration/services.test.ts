import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../../src/app.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

const path = "/api/businesses/me/services";
const haircut = { name: "Haircut", durationMinutes: 30 };
const missingId = randomUUID();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function signInOwner(slug: string) {
  const agent = request.agent(app);
  await agent
    .post("/api/auth/register")
    .send({
      name: slug,
      email: `${slug}@example.com`,
      password: "Sunny-Salon1",
    })
    .expect(201);
  return agent;
}

async function createProfile(slug: string) {
  const agent = await signInOwner(slug);
  await agent
    .post("/api/businesses/me")
    .send({ name: slug, slug, timeZone: "Asia/Kolkata" })
    .expect(201);
  return agent;
}

test("all service routes require a login and an existing business", async () => {
  const guest = request(app);
  await guest.get(path).expect(401);
  await guest.post(path).send(haircut).expect(401);
  await guest.patch(`${path}/${missingId}`).send({ isActive: false }).expect(401);

  const owner = await signInOwner("new-owner");
  await owner.get(path).expect(404);
  await owner.post(path).send(haircut).expect(404);
  await owner.patch(`${path}/${missingId}`).send({ isActive: true }).expect(404);
});

test("owners can edit, deactivate, list and reactivate their services", async () => {
  const owner = await createProfile("my-salon");
  await owner.get(path).expect(200, { services: [] });
  const created = await owner
    .post(path)
    .send({ ...haircut, name: " Haircut " })
    .expect(201);
  expect(created.body).toEqual({ service: { ...haircut, id: expect.any(String), isActive: true } });
  const { service } = created.body as { service: { id: string } };
  const url = `${path}/${service.id}`;
  await owner.patch(url).send({ name: "Haircut and styling", durationMinutes: 45 }).expect(200);
  const inactive = {
    id: service.id,
    name: "Haircut and styling",
    durationMinutes: 45,
    isActive: false,
  };
  await owner.patch(url).send({ isActive: false }).expect(200, { service: inactive });
  await owner.get(path).expect(200, { services: [inactive] });
  await owner
    .patch(url)
    .send({ isActive: true })
    .expect(200, { service: { ...inactive, isActive: true } });
});

test("a second owner can neither list nor edit the first owner's services", async () => {
  const first = await createProfile("first-salon");
  const second = await createProfile("second-salon");
  const created = await first.post(path).send(haircut).expect(201);
  const { service } = created.body as { service: { id: string } };
  await second.get(path).expect(200, { services: [] });
  await second.patch(`${path}/${service.id}`).send({ isActive: false }).expect(404);
  await second.patch(`${path}/${missingId}`).send({ name: "Missing" }).expect(404);
  await first.get(path).expect(200, { services: [service] });
});

test("invalid create and update requests return 400", async () => {
  const owner = await createProfile("test-salon");
  for (const invalid of [
    { name: " " },
    { durationMinutes: 0 },
    { durationMinutes: -5 },
    { durationMinutes: 1.5 },
    { durationMinutes: "30" },
    { durationMinutes: 2147483648 },
    { businessId: missingId },
  ]) {
    await owner
      .post(path)
      .send({ ...haircut, ...invalid })
      .expect(400);
  }
  for (const invalid of [
    {},
    { durationMinutes: 0 },
    { isActive: "false" },
    { ownerId: missingId },
  ]) {
    await owner.patch(`${path}/${missingId}`).send(invalid).expect(400);
  }
  await owner.patch(`${path}/invalid-id`).send({ name: "Haircut" }).expect(400);
  await owner.get(path).expect(200, { services: [] });
});
