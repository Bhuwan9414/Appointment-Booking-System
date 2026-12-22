import type { Request, Response } from "express";
import type { CreateBusinessInput, UpdateBusinessInput } from "./business.schema.js";
import * as businessService from "./business.service.js";

// requireAuth supplies ownerId for every profile route.
export async function create(req: Request, res: Response) {
  const business = await businessService.createBusiness(
    req.ownerId as string,
    req.body as CreateBusinessInput,
  );
  res.status(201).json({ business });
}

export async function get(req: Request, res: Response) {
  const business = await businessService.getBusiness(req.ownerId as string);
  res.json({ business });
}

export async function update(req: Request, res: Response) {
  const business = await businessService.updateBusiness(
    req.ownerId as string,
    req.body as UpdateBusinessInput,
  );
  res.json({ business });
}
