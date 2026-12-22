import { jest } from "@jest/globals";
import express from "express";
import request from "supertest";
import { z } from "zod";
import { app } from "../../src/app.js";
import { errorHandler } from "../../src/middleware/error.middleware.js";
import { validateBody } from "../../src/middleware/validate.middleware.js";
import { AppError } from "../../src/utils/AppError.js";

describe("the real app", () => {
  test("an unknown URL answers 404 in JSON", async () => {
    const res = await request(app).get("/api/nope").expect(404);
    expect(res.body).toEqual({ error: { message: "Route GET /api/nope not found" } });
  });

  test("a malformed JSON body answers 400", async () => {
    const res = await request(app)
      .post("/api/anything")
      .set("Content-Type", "application/json")
      .send("{ not json")
      .expect(400);
    expect(res.body.error.message).toEqual(expect.any(String));
  });
});

// No feature routes exist yet, so a small app with throwaway routes exercises
// each kind of error the middleware handles.
describe("error middleware", () => {
  const testApp = express();
  testApp.use(express.json());
  testApp.get("/app-error", () => {
    throw new AppError(404, "Business not found");
  });
  testApp.post("/validated", validateBody(z.object({ email: z.email() })), (req, res) => {
    res.json(req.body);
  });
  testApp.get("/bug", async () => {
    await Promise.resolve();
    throw new Error("database password is hunter2");
  });
  testApp.use(errorHandler);

  test("an AppError uses its own status and message", async () => {
    const res = await request(testApp).get("/app-error").expect(404);
    expect(res.body).toEqual({ error: { message: "Business not found" } });
  });

  test("invalid input answers 400 with the failing fields", async () => {
    const res = await request(testApp)
      .post("/validated")
      .send({ email: "not-an-email" })
      .expect(400);
    expect(res.body.error.message).toBe("Invalid request data");
    expect(res.body.error.details).toEqual([{ field: "email", message: expect.any(String) }]);
  });

  test("valid input reaches the handler, with unknown fields removed", async () => {
    const res = await request(testApp)
      .post("/validated")
      .send({ email: "priya@example.com", isAdmin: true })
      .expect(200);
    expect(res.body).toEqual({ email: "priya@example.com" });
  });

  test("an unexpected error answers 500 without leaking details", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(testApp).get("/bug").expect(500);
    expect(res.body).toEqual({ error: { message: "Something went wrong" } });
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
    expect(consoleError).toHaveBeenCalled(); // the details are logged on the server instead
    consoleError.mockRestore();
  });
});
