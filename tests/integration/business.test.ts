import request from "supertest";
import { app } from "../../src/app.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

const path = "/api/businesses/me";
const profile = { name: "Priya Salon", slug: "priya-salon", timeZone: "Asia/Kolkata" };

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function registerOwner(email: string) {
  const agent = request.agent(app);
  await agent
    .post("/api/auth/register")
    .send({ name: "Owner", email, password: "Sunny-Salon1" })
    .expect(201);
  return agent;
}

test("all three profile routes require a signed-in owner", async () => {
  await request(app).post(path).send(profile).expect(401);
  await request(app).get(path).expect(401);
  await request(app).patch(path).send({ name: "New name" }).expect(401);
});

test("two owners can only read and update their own profiles", async () => {
  const priya = await registerOwner("priya@example.com");
  const sam = await registerOwner("sam@example.com");
  const created = await priya.post(path).send(profile).expect(201);
  expect(created.body).toEqual({ business: { id: expect.any(String), ...profile } });
  await sam.get(path).expect(404);
  await sam.patch(path).send({ name: "New name" }).expect(404);

  const studio = { ...profile, slug: "sam-studio", name: "Sam Studio" };
  await sam.post(path).send(studio).expect(201);
  const updated = await sam.patch(path).send({ timeZone: "America/New_York" }).expect(200);
  expect(updated.body).toMatchObject({ business: { ...studio, timeZone: "America/New_York" } });
  await sam.patch(path).send({ name: "Sam Fitness" }).expect(200);
  const fetched = await sam.get(path).expect(200);
  expect(fetched.body).toMatchObject({
    business: { name: "Sam Fitness", slug: studio.slug, timeZone: "America/New_York" },
  });
  await priya.get(path).expect(200, created.body);
});

test("a second business or a taken slug returns a conflict", async () => {
  const first = await registerOwner("first@example.com");
  const second = await registerOwner("second@example.com");
  await first.post(path).send(profile).expect(201);
  await first
    .post(path)
    .send({ ...profile, slug: "another-shop" })
    .expect(409);
  await second.post(path).send(profile).expect(409);
});

test("invalid fields are rejected and the slug stays fixed after creation", async () => {
  const owner = await registerOwner("owner@example.com");
  for (const invalid of [
    { name: " " },
    { slug: "Priya--Salon" },
    { timeZone: "Asia/Kolkataa" },
    { ownerId: "another-owner" },
  ]) {
    await owner
      .post(path)
      .send({ ...profile, ...invalid })
      .expect(400);
  }
  const created = await owner.post(path).send(profile).expect(201);
  for (const invalid of [
    {},
    { name: " " },
    { timeZone: "+05:30" },
    { slug: "changed" },
    { ownerId: "another-owner" },
  ]) {
    await owner.patch(path).send(invalid).expect(400);
  }
  await owner.get(path).expect(200, created.body);
});
