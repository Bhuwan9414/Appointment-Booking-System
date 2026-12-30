import type { Request, Response } from "express";
import { businessParams } from "../businesses/business.schema.js";
import {
  appointmentParams,
  type CreateAppointmentInput,
  type UpdateStatusInput,
} from "./appointment.schema.js";
import { createAppointment, recordOutcome } from "./appointment.service.js";

export async function book(req: Request, res: Response) {
  const { slug } = businessParams.parse(req.params);
  const { appointment, created } = await createAppointment(
    slug,
    req.body as CreateAppointmentInput,
  );
  res.status(created ? 201 : 200).json({ appointment });
}

export async function updateStatus(req: Request, res: Response) {
  const { appointmentId } = appointmentParams.parse(req.params);
  const { status } = req.body as UpdateStatusInput;
  const appointment = await recordOutcome(req.ownerId as string, appointmentId, status);
  res.json({ appointment });
}
