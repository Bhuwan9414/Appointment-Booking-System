import { z } from "zod";

// Emails are trimmed and lowercased so "Priya@X.com " and "priya@x.com" are
// the same account (the database also enforces this).
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password needs at least one uppercase letter")
  .regex(/[^A-Za-z0-9]/, "Password needs at least one special character")
  // bcrypt only reads the first 72 bytes and silently ignores the rest.
  .refine((value) => Buffer.byteLength(value) <= 72, "Password is too long");

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long"),
  email,
  password,
});

// Login only checks that a password was sent. The strength rules apply when
// it is created, not every time someone logs in.
export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
