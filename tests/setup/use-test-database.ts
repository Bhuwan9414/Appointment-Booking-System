import "dotenv/config";

// Runs before each test file loads any app code. Pointing DATABASE_URL at the
// test database here means tests never touch the development data.
// (dotenv does not overwrite variables that are already set.)
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Add it to .env (see .env.example).");
}
process.env.DATABASE_URL = testUrl;
