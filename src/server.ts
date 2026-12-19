import { app } from "./app.js";
import { prisma } from "./config/db.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT}`);
});

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
    // Close the database pool only after in-flight requests have finished.
    prisma.$disconnect().catch((disconnectError: unknown) => {
      console.error(disconnectError);
      process.exitCode = 1;
    });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
