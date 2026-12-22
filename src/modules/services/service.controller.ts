import type { Request, Response } from "express";
import {
  serviceParams,
  type CreateServiceInput,
  type UpdateServiceInput,
} from "./service.schema.js";
import * as services from "./service.service.js";

export async function create(req: Request, res: Response) {
  const service = await services.createService(
    req.ownerId as string,
    req.body as CreateServiceInput,
  );
  res.status(201).json({ service });
}

export async function list(req: Request, res: Response) {
  const items = await services.listServices(req.ownerId as string);
  res.json({ services: items });
}

export async function update(req: Request, res: Response) {
  const { serviceId } = serviceParams.parse(req.params);
  const service = await services.updateService(
    req.ownerId as string,
    serviceId,
    req.body as UpdateServiceInput,
  );
  res.json({ service });
}
