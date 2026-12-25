import type { Request, Response } from "express";
import { appointmentParams, type UpdateStatusInput } from "./appointment.schema.js";
import { recordOutcome } from "./appointment.service.js";

export async function updateStatus(req: Request, res: Response) {
  const { appointmentId } = appointmentParams.parse(req.params);
  const { status } = req.body as UpdateStatusInput;
  const appointment = await recordOutcome(req.ownerId as string, appointmentId, status);
  res.json({ appointment });
}
