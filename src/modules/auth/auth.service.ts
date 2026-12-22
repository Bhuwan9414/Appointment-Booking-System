import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../config/db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import { signAccessToken } from "../../utils/jwt.js";
import type { LoginInput, RegisterInput } from "./auth.schema.js";

export const REFRESH_TOKEN_DAYS = 7;

// bcrypt work factor: each +1 doubles the time to hash (and to guess).
const BCRYPT_ROUNDS = 10;

// Compared against when the email does not exist, so a wrong email takes as
// long as a wrong password and attackers cannot tell which emails exist.
const DUMMY_HASH = "$2b$10$WSA9ApNgdGQIUrfQENrM5eewUd0QDMe8disyD8x2Rro3ndZlI0K4O";

// The owner fields that are safe to send to the client (no password hash).
const publicOwner = { id: true, name: true, email: true } as const;

export async function register(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const owner = await createOwner({ name: input.name, email: input.email, passwordHash });
  return { owner, ...(await createSession(owner.id)) };
}

async function createOwner(data: { name: string; email: string; passwordHash: string }) {
  try {
    return await prisma.owner.create({ data, select: publicOwner });
  } catch (error) {
    // P2002 = unique constraint failed. The only unique field here is email.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(409, "This email is already registered");
    }
    throw error;
  }
}

export async function login(input: LoginInput) {
  const owner = await prisma.owner.findUnique({ where: { email: input.email } });
  const passwordMatches = await bcrypt.compare(input.password, owner?.passwordHash ?? DUMMY_HASH);

  // The same message for both cases, so the response does not reveal
  // whether the email is registered.
  if (!owner || !passwordMatches) {
    throw new AppError(401, "Invalid email or password");
  }

  return {
    owner: { id: owner.id, name: owner.name, email: owner.email },
    ...(await createSession(owner.id)),
  };
}

/** Swaps a valid refresh token for a new pair of tokens (rotation). */
export async function refresh(refreshToken: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(refreshToken) },
  });

  if (!stored || stored.expiresAt <= new Date()) {
    throw new AppError(401, "Session expired, please log in again");
  }

  // Mark this token as used. The `revokedAt: null` condition makes this
  // atomic: if two requests race with the same token, only one succeeds.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  if (count === 0) {
    // The token was already used. Either a bug or someone copied it, so end
    // every session of this owner to be safe.
    await revokeAllSessions(stored.ownerId);
    throw new AppError(401, "Session expired, please log in again");
  }

  return createSession(stored.ownerId);
}

/** Ends the session that owns this refresh token. Safe to call twice. */
export async function logout(refreshToken: string) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getOwner(ownerId: string) {
  const owner = await prisma.owner.findUnique({ where: { id: ownerId }, select: publicOwner });
  if (!owner) {
    throw new AppError(401, "Not logged in or session expired");
  }
  return owner;
}

/** Creates an access token and a stored refresh token for the owner. */
async function createSession(ownerId: string) {
  // A long random string, not a JWT: it only needs to be unguessable.
  const refreshToken = randomBytes(32).toString("base64url");

  await prisma.refreshToken.create({
    data: {
      ownerId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  return { accessToken: signAccessToken(ownerId), refreshToken };
}

async function revokeAllSessions(ownerId: string) {
  await prisma.refreshToken.updateMany({
    where: { ownerId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// SHA-256 is enough here (unlike passwords) because the token is already
// long and random, so it cannot be guessed by trying many values.
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
