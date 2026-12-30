import type { Request, Response } from "express";
import {
  businessParams,
  type CreateBusinessInput,
  type UpdateBusinessInput,
} from "./business.schema.js";
import * as businessService from "./business.service.js";

export async function getPublic(req: Request, res: Response) {
  const { slug } = businessParams.parse(req.params);
  res.json(await businessService.getPublicBusiness(slug));
}

// requireAuth supplies ownerId for the owner routes below.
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
