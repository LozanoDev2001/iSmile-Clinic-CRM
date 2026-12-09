import type { z } from "zod";
import type { NamedRef } from "@backend/features/patients/patients.types";
import type { OpeningHours } from "@backend/features/settings/settings.types";
import type { APPOINTMENT_STATUSES, BOOKING_SOURCES, bookAppointmentSchema, rescheduleAppointmentSchema } from "./appointment.schema";

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type BookingSource = (typeof BOOKING_SOURCES)[number];
export type BookAppointmentInput = z.input<typeof bookAppointmentSchema>;
export type RescheduleAppointmentInput = z.input<typeof rescheduleAppointmentSchema>;

/** A note recorded with a status change, such as the procedure done in the chair. */
export interface AppointmentNote {
  id: string;
  body: string;
  /** The status the appointment moved to when the note was written. */
  status: AppointmentStatus;
  authorName: string;
  createdAt: Date;
}

export interface CalendarAppointment {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  bookingSource: string | null;
  notes: string | null;
  patient: { id: string; name: string; patientNo: string; phone: string | null; payerName: string | null };
  dentist: NamedRef | null;
  /** The first booked service. */
  service: NamedRef | null;
  /** Every booked service, in order. */
  services: NamedRef[];
  chair: NamedRef | null;
}

/** An open bookable day and how many start times it has. */
export interface OpenDay {
  date: string;
  slots: number;
}

export interface BookableService extends NamedRef {
  durationMinutes: number | null;
  /** List price in pesos, as invoiced unless the dentist has their own price. */
  price: number;
  /** Treatment category key; null = uncategorized. */
  categoryKey: string | null;
}

/** A bookable provider and the services they are set up for (empty = not configured). */
export interface BookableDentist extends NamedRef {
  serviceIds: string[];
  /** Dentist-specific price and length where they differ from the service's own. */
  overrides: { serviceId: string; price: number | null; durationMinutes: number | null }[];
}

export interface BookingOptions {
  dentists: BookableDentist[];
  services: BookableService[];
  /** Switched-on treatment categories, in the clinic's order, for choosing a service by category. */
  categories: { key: string; label: string }[];
  hours: OpeningHours[];
  /** Set for scoped users (dentists), who can only book themselves. */
  lockedDentistId: string | null;
}
