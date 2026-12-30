import { prisma } from "../../config/db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import type { CreateBusinessInput, UpdateBusinessInput } from "./business.schema.js";

// Use the same profile shape for every response and for lookups by other modules.
const profileFields = { id: true, name: true, slug: true, timeZone: true } as const;

export async function createBusiness(ownerId: string, input: CreateBusinessInput) {
  try {
    return await prisma.business.create({
      data: { ...input, ownerId },
      select: profileFields,
    });
  } catch (error) {
    // P2002 means the owner ID or slug is already in use. Check for an existing
    // profile first to give the owner the most relevant conflict message.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.business.findUnique({
        where: { ownerId },
        select: { id: true },
      });
      if (existing) throw new AppError(409, "You already have a business profile");
      throw new AppError(409, "This booking slug is already taken");
    }
    throw error;
  }
}

/** Finds the signed-in owner's business for profile, service, and schedule operations. */
export async function getBusiness(ownerId: string) {
  const business = await prisma.business.findUnique({ where: { ownerId }, select: profileFields });
  if (!business) throw new AppError(404, "Business profile not found");
  return business;
}

/** Returns what a customer sees on the booking page. Owner details are never included. */
export async function getPublicBusiness(slug: string) {
  const found = await prisma.business.findUnique({
    where: { slug },
    select: {
      name: true,
      slug: true,
      timeZone: true,
      // Customers can only book active services.
      services: {
        where: { isActive: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true, durationMinutes: true },
      },
    },
  });
  if (!found) throw new AppError(404, "Business not found");

  const { services, ...business } = found;
  return { business, services };
}

export async function updateBusiness(ownerId: string, input: UpdateBusinessInput) {
  // Apply only the supplied settings. The original slug stays on the profile.
  const data: Prisma.BusinessUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.timeZone !== undefined) data.timeZone = input.timeZone;

  try {
    return await prisma.business.update({ where: { ownerId }, data, select: profileFields });
  } catch (error) {
    // Prisma reports P2025 when the update matches no business for this owner.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new AppError(404, "Business profile not found");
    }
    throw error;
  }
}
