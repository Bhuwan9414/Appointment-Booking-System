import { prisma } from "../../config/db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import { getBusiness } from "../businesses/business.service.js";
import type { CreateServiceInput, UpdateServiceInput } from "./service.schema.js";

const serviceFields = { id: true, name: true, durationMinutes: true, isActive: true } as const;

export async function createService(ownerId: string, input: CreateServiceInput) {
  const business = await getBusiness(ownerId);
  return prisma.service.create({
    data: { businessId: business.id, ...input },
    select: serviceFields,
  });
}

export async function listServices(ownerId: string) {
  const business = await getBusiness(ownerId);
  // Include inactive services so the owner can see and reactivate them.
  return prisma.service.findMany({
    where: { businessId: business.id },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: serviceFields,
  });
}

export async function updateService(ownerId: string, serviceId: string, input: UpdateServiceInput) {
  const business = await getBusiness(ownerId);
  const data: Prisma.ServiceUpdateManyMutationInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.durationMinutes !== undefined) data.durationMinutes = input.durationMinutes;
  // Deactivation preserves the service record that existing appointments reference.
  if (input.isActive !== undefined) data.isActive = input.isActive;

  // Scope the write itself to the owner's business. A service ID alone never grants access.
  const [service] = await prisma.service.updateManyAndReturn({
    where: { id: serviceId, businessId: business.id },
    data,
    select: serviceFields,
  });
  if (!service) throw new AppError(404, "Service not found");
  return service;
}
