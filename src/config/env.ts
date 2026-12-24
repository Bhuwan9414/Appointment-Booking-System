import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters")
    .refine((secret) => !secret.startsWith("replace-me"), "Set a real JWT_SECRET in .env"),
});

// Fail at startup if required settings are missing or invalid.
export const env = envSchema.parse(process.env);
