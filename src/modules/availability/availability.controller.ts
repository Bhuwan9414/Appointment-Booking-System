import type { Request, Response } from "express";
import {
  timeOffParams,
  type CreateTimeOffInput,
  type WorkingHoursInput,
} from "./availability.schema.js";
import * as availability from "./availability.service.js";

// requireAuth supplies ownerId for every route here.
export async function getWorkingHours(req: Request, res: Response) {
  const workingHours = await availability.getWorkingHours(req.ownerId as string);
  res.json({ workingHours });
}

export async function setWorkingHours(req: Request, res: Response) {
  const workingHours = await availability.setWorkingHours(
    req.ownerId as string,
    req.body as WorkingHoursInput,
  );
  res.json({ workingHours });
}

export async function listTimeOff(req: Request, res: Response) {
  const timeOff = await availability.listTimeOff(req.ownerId as string);
  res.json({ timeOff });
}

export async function createTimeOff(req: Request, res: Response) {
  const result = await availability.createTimeOff(
    req.ownerId as string,
    req.body as CreateTimeOffInput,
  );
  res.status(201).json(result);
}

export async function deleteTimeOff(req: Request, res: Response) {
  const { timeOffId } = timeOffParams.parse(req.params);
  await availability.deleteTimeOff(req.ownerId as string, timeOffId);
  res.status(204).end();
}
