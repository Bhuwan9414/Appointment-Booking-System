import { prisma } from "../../config/db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import type { CreateBusinessInput, UpdateBusinessInput } from "./business.schema.js";

const profileFields = { id: true, name: true, slug: true, timeZone: true } as const;

export async function createBusiness(ownerId: string, input: CreateBusinessInput) {
  try {
    return await prisma.business.create({
      data: { ...input, ownerId },
      select: profileFields,
    });
  } catch (error) {
    // The database enforces both unique constraints even if two creates arrive together.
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

export async function getBusiness(ownerId: string) {
  const business = await prisma.business.findUnique({ where: { ownerId }, select: profileFields });
  if (!business) throw new AppError(404, "Business profile not found");
  return business;
}

export async function updateBusiness(ownerId: string, input: UpdateBusinessInput) {
  const data: Prisma.BusinessUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.timeZone !== undefined) data.timeZone = input.timeZone;

  try {
    return await prisma.business.update({ where: { ownerId }, data, select: profileFields });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new AppError(404, "Business profile not found");
    }
    throw error;
  }
}

