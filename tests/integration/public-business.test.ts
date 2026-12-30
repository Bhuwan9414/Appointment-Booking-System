import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/db.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

const url = "/api/public/businesses";

function createSalon(slug: string) {
  return prisma.business.create({
    data: {
      name: "My Salon",
      slug,
      timeZone: "Asia/Kolkata",
      owner: {
        create: { name: "Owner", email: `${slug}@example.com`, passwordHash: "unused" },
      },
    },
  });
}

test("shows only this business's active services, without any owner details", async () => {
  const { id: businessId } = await createSalon("my-salon");
  const { id: otherId } = await createSalon("other-salon");
  const haircut = await prisma.service.create({
    data: { businessId, name: "Haircut", durationMinutes: 45 },
  });
  const beardTrim = await prisma.service.create({
    data: { businessId, name: "Beard trim", durationMinutes: 15 },
  });
  await prisma.service.createMany({
    data: [
      { businessId, name: "Old service", durationMinutes: 30, isActive: false },
      { businessId: otherId, name: "Other salon's service", durationMinutes: 30 },
    ],
  });

  // Matching the exact body also proves that no private field is returned.
  await request(app)
    .get(`${url}/my-salon`)
    .expect(200, {
      business: { name: "My Salon", slug: "my-salon", timeZone: "Asia/Kolkata" },
      services: [
        { id: beardTrim.id, name: "Beard trim", durationMinutes: 15 },
        { id: haircut.id, name: "Haircut", durationMinutes: 45 },
      ],
    });
});

test("a business without services returns an empty list", async () => {
  await createSalon("my-salon");
  const res = await request(app).get(`${url}/my-salon`).expect(200);
  expect(res.body.services).toEqual([]);
});

test("an unknown slug answers 404 and a badly formed one answers 400", async () => {
  await request(app).get(`${url}/no-such-salon`).expect(404);
  await request(app).get(`${url}/Not_A_Slug`).expect(400);
});
