import type { AppointmentStatus, CalendarAppointment } from "@backend/features/appointments/appointments.types";

/** A clinic-local appointment on 2 Nov 2026 (Manila is UTC+8), for selector tests only. */
export function appointment(id: string, time: string, minutes: number, status: AppointmentStatus, chair: string | null = "Chair 2"): CalendarAppointment {
  const startsAt = new Date(`2026-11-02T${time}:00+08:00`);
  return {
    id,
    startsAt,
    endsAt: new Date(startsAt.getTime() + minutes * 60_000),
    status,
    bookingSource: null,
    notes: null,
    patient: { id: `p-${id}`, name: `Patient ${id}`, patientNo: "P-0001", phone: null, payerName: null },
    dentist: { id: "d1", name: "Dr. Lim" },
    service: { id: "s1", name: "Braces adjustment" },
    services: [{ id: "s1", name: "Braces adjustment" }],
    chair: chair ? { id: chair, name: chair } : null,
  };
}
