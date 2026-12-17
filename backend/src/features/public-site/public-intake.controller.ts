"use server";

import { runAction, type ActionResult } from "@backend/lib/api/response";
import { getRequestContext } from "@backend/lib/request-context";
import type { BookingRequestInput } from "./public-intake.schema";
import { requestAppointment, verifyReturningPatient } from "./public-intake.service";

/** Public: the website's appointment request. No session; the clinic comes from configuration and every call is rate limited. */
export async function requestAppointmentAction(input: BookingRequestInput): Promise<ActionResult> {
  return runAction(async () => {
    const { ipAddress } = await getRequestContext();
    await requestAppointment(input, ipAddress);
    return undefined;
  });
}

/** Public: checks a returning patient's name and email or phone against the clinic's records. Rate limited. */
export async function verifyReturningPatientAction(input: { fullName: string; lookup: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { ipAddress } = await getRequestContext();
    await verifyReturningPatient(input, ipAddress);
    return undefined;
  });
}
