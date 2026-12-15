import request from "supertest";
import { app } from "../../src/app.js";

test("GET /health reports that the API is running", async () => {
  await request(app).get("/health").expect(200, { status: "ok" });
});
