import "server-only";
import { prisma } from "@backend/lib/prisma";
import { scopeWhere } from "@backend/features/patients/patients.repository";
import type { RecordScope } from "@backend/lib/authorization";

/** Dashboard queries cover one window of a single clinic; small enough to total in code. */
export const dashboardRepository = {
  leads(clinicId: string, from: Date, to: Date) {
    return prisma.lead.findMany({ where: { clinicId, createdAt: { gte: from, lt: to } }, select: { status: true, appointmentId: true, source: { select: { name: true } } } });
  },

  leadCount(clinicId: string, from: Date, to: Date) {
    return prisma.lead.count({ where: { clinicId, createdAt: { gte: from, lt: to } } });
  },

  leadDates(clinicId: string, from: Date, to: Date) {
    return Promise.all([
      prisma.lead.findMany({ where: { clinicId, createdAt: { gte: from, lt: to } }, select: { createdAt: true } }),
      prisma.lead.findMany({ where: { clinicId, status: "won", closedAt: { gte: from, lt: to } }, select: { closedAt: true } }),
    ]);
  },

  /** Leads created in the range, or won/terminated in it: one query, only the dates and status. */
  leadOutcomes(clinicId: string, from: Date, to: Date) {
    const range = { gte: from, lt: to };
    return prisma.lead.findMany({
      where: { clinicId, OR: [{ createdAt: range }, { status: { in: ["won", "lost"] }, closedAt: range }] },
      select: { createdAt: true, closedAt: true, status: true },
    });
  },

  bookingsMade(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.count({ where: { clinicId, createdAt: { gte: from, lt: to }, status: { not: "cancelled" } } });
  },

  visitOutcomes(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.groupBy({ by: ["status"], where: { clinicId, startsAt: { gte: from, lt: to }, status: { in: ["completed", "no_show"] } }, _count: true });
  },

  contactedLeads(clinicId: string, from: Date, to: Date, activityTypes: readonly string[]) {
    return prisma.leadActivity.findMany({
      where: { activityType: { in: [...activityTypes] }, occurredAt: { gte: from, lt: to }, lead: { clinicId } },
      distinct: ["leadId"],
      select: { leadId: true },
    });
  },

  chatMessages(clinicId: string, from: Date, to: Date) {
    return prisma.message.findMany({
      where: { kind: "chat", sentAt: { gte: from, lt: to }, conversation: { clinicId } },
      select: { conversationId: true, direction: true, sentAt: true },
      orderBy: [{ conversationId: "asc" }, { sentAt: "asc" }],
    });
  },

  completedVisits(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, status: "completed", startsAt: { gte: from, lt: to } },
      select: { patientId: true, dentist: { select: { fullName: true } } },
    });
  },

  /** The contact city of each patient in scope with a completed visit in the window, one row per patient. */
  visitedPatientCities(scope: RecordScope, from: Date, to: Date) {
    return prisma.patient.findMany({
      where: { ...scopeWhere(scope), appointments: { some: { status: "completed", startsAt: { gte: from, lt: to } } } },
      select: { contact: { select: { city: true, cityPsgc: true } } },
    });
  },

  /** The contact city of each patient in scope registered before `to` with no completed visit before it. */
  noVisitPatientCities(scope: RecordScope, to: Date) {
    return prisma.patient.findMany({
      where: { ...scopeWhere(scope), createdAt: { lt: to }, appointments: { none: { status: "completed", startsAt: { lt: to } } } },
      select: { contact: { select: { city: true, cityPsgc: true } } },
    });
  },

  /** The contact city of each open lead created in the window whose contact is not a patient yet, one row per contact. */
  openLeadCities(clinicId: string, from: Date, to: Date) {
    return prisma.lead.findMany({
      where: { clinicId, status: "open", createdAt: { gte: from, lt: to }, contact: { patient: null } },
      distinct: ["contactId"],
      select: { contact: { select: { city: true, cityPsgc: true } } },
    });
  },

  bookingSources(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.groupBy({ by: ["bookingSource"], where: { clinicId, createdAt: { gte: from, lt: to }, status: { not: "cancelled" } }, _count: true });
  },

  /** Appointment counts by status, limited to one dentist when `dentistId` is set. */
  statusCounts(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.appointment.groupBy({ by: ["status"], where: { clinicId, ...(dentistId ? { dentistId } : {}), startsAt: { gte: from, lt: to } }, _count: true });
  },


  invoicesByDentist(clinicId: string, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, status: { not: "void" }, issuedAt: { gte: from, lt: to } },
      select: { grandTotal: true, taxTotal: true, appointment: { select: { dentist: { select: { fullName: true } } } } },
    });
  },

  /** Invoices for one dentist's visits (or every dentist's), void ones left out. */
  dentistInvoices(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, status: { not: "void" }, issuedAt: { gte: from, lt: to }, ...(dentistId ? { appointment: { dentistId } } : {}) },
      select: { issuedAt: true, grandTotal: true, taxTotal: true },
    });
  },

  completedStarts(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.appointment.findMany({ where: { clinicId, ...(dentistId ? { dentistId } : {}), status: "completed", startsAt: { gte: from, lt: to } }, select: { startsAt: true } });
  },

  /** Start times of appointments still on the books, for marking busy days. */
  bookedStarts(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.appointment.findMany({ where: { clinicId, ...(dentistId ? { dentistId } : {}), status: { notIn: ["cancelled", "no_show"] }, startsAt: { gte: from, lt: to } }, select: { startsAt: true } });
  },

  /** Upcoming appointments booked since `since`, newest booking first. */
  recentBookings(clinicId: string, dentistId: string | undefined, since: Date, now: Date, take: number) {
    return prisma.appointment.findMany({
      where: { clinicId, ...(dentistId ? { dentistId } : {}), createdAt: { gte: since }, startsAt: { gte: now }, status: { not: "cancelled" } },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        bookingSource: true,
        createdAt: true,
        patient: { select: { contact: { select: { fullName: true } } } },
        service: { select: { name: true } },
        createdBy: { select: { fullName: true } },
      },
    });
  },

  lastVisit(clinicId: string, patientId: string, before: Date) {
    return prisma.appointment.findFirst({
      where: { clinicId, patientId, status: "completed", startsAt: { lt: before } },
      orderBy: { startsAt: "desc" },
      select: { startsAt: true, service: { select: { name: true } } },
    });
  },

  /** Invoice lines for one dentist's visits (or every dentist's), void invoices left out, oldest first. */
  dentistInvoiceLines(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, status: { not: "void" }, issuedAt: { gte: from, lt: to }, ...(dentistId ? { appointment: { dentistId } } : {}) },
      orderBy: [{ issuedAt: "asc" }, { number: "asc" }],
      select: {
        number: true,
        issuedAt: true,
        patient: { select: { contact: { select: { fullName: true } } } },
        invoiceItems: { orderBy: { position: "asc" }, select: { description: true, qty: true, lineTotal: true, discount: true, taxType: true } },
      },
    });
  },

  /** Completed visits in a window, newest first, for finding patients due back. */
  completedVisitsWithPatient(clinicId: string, dentistId: string | undefined, from: Date, to: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, ...(dentistId ? { dentistId } : {}), status: "completed", startsAt: { gte: from, lt: to } },
      orderBy: { startsAt: "desc" },
      select: { startsAt: true, patientId: true, patient: { select: { contact: { select: { fullName: true, phone: true } } } }, service: { select: { name: true } } },
    });
  },

  /** Which of these patients already have a visit booked from `from` on. */
  patientsBookedFrom(clinicId: string, patientIds: string[], from: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, patientId: { in: patientIds }, startsAt: { gte: from }, status: { in: ["booked", "confirmed", "checked_in", "in_progress"] } },
      distinct: ["patientId"],
      select: { patientId: true },
    });
  },

  pendingDrafts(clinicId: string) {
    return prisma.miaDraft.count({ where: { clinicId, status: "pending" } });
  },

  /** Open leads with a call or follow-up due before the given instant; booked consults are already handled. */
  dueLeads(clinicId: string, before: Date) {
    return prisma.lead.count({ where: { clinicId, status: "open", stage: { not: "consult_booked" }, nextActionAt: { lt: before } } });
  },
};
