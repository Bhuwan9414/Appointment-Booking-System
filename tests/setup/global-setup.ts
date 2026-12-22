import "dotenv/config";
import { execSync } from "node:child_process";

// Runs once before all tests: creates the test database if it does not exist
// and applies every migration, so it always matches the schema.
export default function globalSetup() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error("TEST_DATABASE_URL is not set. Add it to .env (see .env.example).");
  }

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe", // quiet unless it fails
  });
}
