import { join } from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { notFound } from "./middleware/notFound.middleware.js";
import { router } from "./routes/index.js";

export const app = express();

app.disable("x-powered-by");
app.use(express.json());
app.use(cookieParser()); // fills req.cookies

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// All feature routes live under /api, e.g. /api/auth/login.
app.use("/api", router);

// Serve only the local booking preview, on the same port as the API.
if (env.NODE_ENV === "development") {
  app.get("/ui-preview.html", (_req, res) => {
    res.sendFile(join(import.meta.dirname, "../docs/ui-preview.html"));
  });
}

// These two must come last: notFound catches requests no route matched,
// errorHandler catches errors from everything above it.
app.use(notFound);
app.use(errorHandler);
