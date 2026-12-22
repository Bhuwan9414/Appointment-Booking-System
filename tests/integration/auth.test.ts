import express from "express";
import jwt from "jsonwebtoken";
import request, { type Response } from "supertest";
import { app } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { createAuthLimiter } from "../../src/middleware/rateLimit.middleware.js";
import { disconnectDatabase, resetDatabase } from "../helpers/db.js";

const owner = { name: "Priya", email: "priya@example.com", password: "Sunny-Salon1" };

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

/** Returns the full Set-Cookie header for one cookie, e.g. "access_token=...; Path=/; HttpOnly". */
function setCookie(res: Response, name: string): string | undefined {
  const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
  return cookies?.find((cookie) => cookie.startsWith(`${name}=`));
}

/** Returns just the value of a cookie set by the response. */
function cookieValue(res: Response, name: string): string {
  return setCookie(res, name)?.split(";")[0]?.split("=")[1] ?? "";
}

describe("POST /api/auth/register", () => {
  test("creates the owner and sets secure login cookies", async () => {
    const res = await request(app).post("/api/auth/register").send(owner).expect(201);

    expect(res.body).toEqual({
      owner: { id: expect.any(String), name: "Priya", email: "priya@example.com" },
    });
    for (const name of ["access_token", "refresh_token"]) {
      expect(setCookie(res, name)).toContain("HttpOnly");
      expect(setCookie(res, name)).toContain("SameSite=Strict");
    }
    // The refresh cookie is only sent to the auth endpoints.
    expect(setCookie(res, "refresh_token")).toContain("Path=/api/auth;");
  });

  test("never returns the password hash", async () => {
    const res = await request(app).post("/api/auth/register").send(owner).expect(201);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  test("stores the email trimmed and lowercase", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...owner, email: "  Priya@Example.COM " })
      .expect(201);
    expect(res.body.owner.email).toBe("priya@example.com");
  });

  test("rejects an email that is already registered, whatever its case", async () => {
    await request(app).post("/api/auth/register").send(owner).expect(201);
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...owner, email: "PRIYA@example.com" })
      .expect(409);
    expect(res.body.error.message).toBe("This email is already registered");
  });

  test.each([
    ["Sunny-1", "Password must be at least 8 characters"],
    ["sunny-salon1", "Password needs at least one uppercase letter"],
    ["SunnySalon1", "Password needs at least one special character"],
  ])("rejects the weak password %s", async (password, message) => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...owner, password })
      .expect(400);
    expect(res.body.error.details).toContainEqual({ field: "password", message });
  });
});

describe("POST /api/auth/login", () => {
  beforeEach(async () => {
    await request(app).post("/api/auth/register").send(owner).expect(201);
  });

  test("logs in with the right password and sets cookies", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: owner.email, password: owner.password })
      .expect(200);
    expect(res.body.owner.email).toBe(owner.email);
    expect(setCookie(res, "access_token")).toBeDefined();
    expect(setCookie(res, "refresh_token")).toBeDefined();
  });

  test("gives the same answer for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: owner.email, password: "Wrong-Password1" })
      .expect(401);
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: owner.password })
      .expect(401);

    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.message).toBe("Invalid email or password");
  });
});

describe("GET /api/auth/me", () => {
  test("returns the logged-in owner", async () => {
    // An agent keeps cookies between requests, like a browser.
    const browser = request.agent(app);
    await browser.post("/api/auth/register").send(owner).expect(201);

    const res = await browser.get("/api/auth/me").expect(200);
    expect(res.body.owner.email).toBe(owner.email);
  });

  test("rejects a request without a login cookie", async () => {
    await request(app).get("/api/auth/me").expect(401);
  });

  test("rejects a forged token", async () => {
    const forged = jwt.sign({}, "some-other-secret-that-is-long-enough!!", { subject: "x" });
    await request(app).get("/api/auth/me").set("Cookie", `access_token=${forged}`).expect(401);
  });

  test("rejects an expired token", async () => {
    const expired = jwt.sign({}, env.JWT_SECRET, { subject: "x", expiresIn: -10 });
    await request(app).get("/api/auth/me").set("Cookie", `access_token=${expired}`).expect(401);
  });
});

describe("POST /api/auth/refresh", () => {
  test("swaps the refresh token for a new pair", async () => {
    const browser = request.agent(app);
    const registered = await browser.post("/api/auth/register").send(owner).expect(201);

    const refreshed = await browser.post("/api/auth/refresh").expect(204);
    expect(cookieValue(refreshed, "refresh_token")).not.toBe(
      cookieValue(registered, "refresh_token"),
    );
    await browser.get("/api/auth/me").expect(200);
  });

  test("a reused refresh token ends every session of that owner", async () => {
    const browser = request.agent(app);
    const registered = await browser.post("/api/auth/register").send(owner).expect(201);
    const oldToken = cookieValue(registered, "refresh_token");
    await browser.post("/api/auth/refresh").expect(204); // old token is now used up

    // Someone replays the old token...
    await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `refresh_token=${oldToken}`)
      .expect(401);

    // ...so the real user's newer session is ended too.
    await browser.post("/api/auth/refresh").expect(401);
  });

  test("rejects a request without a refresh cookie", async () => {
    await request(app).post("/api/auth/refresh").expect(401);
  });
});

describe("POST /api/auth/logout", () => {
  test("ends the session so the refresh token stops working", async () => {
    const browser = request.agent(app);
    const registered = await browser.post("/api/auth/register").send(owner).expect(201);
    const refreshToken = cookieValue(registered, "refresh_token");

    await browser.post("/api/auth/logout").expect(204);

    await browser.get("/api/auth/me").expect(401); // cookies were cleared
    await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `refresh_token=${refreshToken}`)
      .expect(401); // and the token itself is revoked
  });

  test("works even when not logged in", async () => {
    await request(app).post("/api/auth/logout").expect(204);
  });
});

describe("rate limiting", () => {
  test("answers 429 after too many attempts", async () => {
    // The app raises the limit in tests, so check the limiter on its own.
    const limited = express();
    limited.post("/login", createAuthLimiter(2), (_req, res) => {
      res.json({ ok: true });
    });

    await request(limited).post("/login").expect(200);
    await request(limited).post("/login").expect(200);
    const res = await request(limited).post("/login").expect(429);
    expect(res.body).toEqual({ error: { message: "Too many attempts, please try again later" } });
  });
});
