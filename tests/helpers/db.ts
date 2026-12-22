import { prisma } from "../../src/config/db.js";

/** Empties every table so each test starts from a clean database. */
export async function resetDatabase() {
  await prisma.$executeRaw`
    TRUNCATE owners, businesses, services, working_hours, time_off, appointments, refresh_tokens
    CASCADE
  `;
}

/** Closes the connection pool so Jest can exit after a test file. */
export async function disconnectDatabase() {
  await prisma.$disconnect();
}
