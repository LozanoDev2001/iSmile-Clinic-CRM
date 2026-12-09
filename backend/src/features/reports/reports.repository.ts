import "server-only";
import { providerWhere } from "@backend/features/providers/providers.repository";
import { prisma } from "@backend/lib/prisma";

/** Report queries read whole periods; a clinic's month is small enough to total in code. */
export const reportsRepository = {
  /** Lines of non-void invoices issued in [from, to), with each line's service and the invoice's dentist and HMO share. */
  serviceInvoices(clinicId: string, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, status: { not: "void" }, issuedAt: { gte: from, lt: to } },
      select: {
        grandTotal: true,
        hmoDue: true,
        dentist: { select: { fullName: true } },
        appointment: { select: { dentist: { select: { fullName: true } } } },
        invoiceItems: { select: { qty: true, lineTotal: true, discount: true, taxType: true, description: true, service: { select: { name: true, kind: true, categoryKey: true } } } },
      },
    });
  },

  /** Appointments starting in [from, to) that still took or hold a slot, with their services and length. */
  serviceAppointments(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, startsAt: { gte: from, lt: to }, status: { notIn: ["cancelled", "no_show"] } },
      select: { startsAt: true, endsAt: true, services: { select: { service: { select: { name: true } } } } },
    });
  },

  invoices(clinicId: string, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, issuedAt: { gte: from, lt: to } },
      orderBy: { issuedAt: "asc" },
      select: {
        id: true,
        number: true,
        issuedAt: true,
        status: true,
        subtotal: true,
        discountTotal: true,
        taxTotal: true,
        grandTotal: true,
        hmoDue: true,
        discountType: true,
        payer: { select: { name: true } },
        patient: { select: { patientNo: true, contact: { select: { fullName: true } } } },
        appointment: { select: { dentist: { select: { id: true, fullName: true } } } },
        invoiceItems: { select: { description: true }, orderBy: { position: "asc" } },
        paymentAllocations: { select: { amount: true, payment: { select: { status: true } } } },
      },
    });
  },

  payments(clinicId: string, from: Date, to: Date) {
    return prisma.payment.findMany({ where: { clinicId, receivedAt: { gte: from, lt: to }, status: "posted" }, select: { amount: true, method: true } });
  },

  leadsCreated(clinicId: string, from: Date, to: Date, activityTypes: readonly string[]) {
    return prisma.lead.findMany({
      where: { clinicId, createdAt: { gte: from, lt: to } },
      select: {
        status: true,
        appointmentId: true,
        source: { select: { name: true } },
        assignedTo: { select: { fullName: true } },
        leadActivities: { where: { activityType: { in: [...activityTypes] } }, select: { activityType: true } },
      },
    });
  },

  leadsCreatedCount(clinicId: string, from: Date, to: Date) {
    return prisma.lead.count({ where: { clinicId, createdAt: { gte: from, lt: to } } });
  },

  leadsClosed(clinicId: string, from: Date, to: Date) {
    return prisma.lead.findMany({
      where: { clinicId, status: { in: ["won", "lost"] }, closedAt: { gte: from, lt: to } },
      select: { status: true, wonValue: true, closedReason: true, createdAt: true, closedAt: true, source: { select: { name: true } }, assignedTo: { select: { fullName: true } } },
    });
  },

  /** Invoices issued in [from, to) with what the Overview needs to filter and total them. */
  overviewInvoices(clinicId: string, from: Date, to: Date) {
    return prisma.invoice.findMany({
      where: { clinicId, issuedAt: { gte: from, lt: to } },
      select: {
        id: true,
        issuedAt: true,
        status: true,
        grandTotal: true,
        taxTotal: true,
        hmoDue: true,
        patientId: true,
        dentistId: true,
        appointment: { select: { dentistId: true } },
        invoiceItems: { select: { serviceId: true, lineTotal: true, discount: true, taxType: true } },
        paymentAllocations: { select: { amount: true, payment: { select: { status: true } } } },
      },
    });
  },

  /** Posted payments received in [from, to), with the invoices they were applied to. */
  overviewPayments(clinicId: string, from: Date, to: Date) {
    return prisma.payment.findMany({
      where: { clinicId, status: "posted", receivedAt: { gte: from, lt: to } },
      select: {
        amount: true,
        method: true,
        receivedAt: true,
        patientId: true,
        paymentAllocations: { select: { amount: true, invoice: { select: { dentistId: true, appointment: { select: { dentistId: true } }, invoiceItems: { select: { serviceId: true } } } } } },
      },
    });
  },

  overviewAppointments(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, startsAt: { gte: from, lt: to } },
      select: { startsAt: true, endsAt: true, status: true, bookingSource: true, patientId: true, dentistId: true, chairId: true, services: { select: { serviceId: true } } },
    });
  },

  overviewNewPatients(clinicId: string, from: Date, to: Date) {
    return prisma.patient.findMany({
      where: { clinicId, createdAt: { gte: from, lt: to } },
      select: { id: true, primaryDentistId: true, leads: { take: 1, orderBy: { createdAt: "asc" }, select: { source: { select: { id: true, name: true } } } } },
    });
  },

  /** Of these patients, the ones with a completed visit before `before`. */
  async patientsSeenBefore(clinicId: string, patientIds: string[], before: Date) {
    if (!patientIds.length) return new Set<string>();
    const rows = await prisma.appointment.findMany({
      where: { clinicId, patientId: { in: patientIds }, status: "completed", startsAt: { lt: before } },
      select: { patientId: true },
      distinct: ["patientId"],
    });
    return new Set(rows.map((r) => r.patientId));
  },

  /** Patients who came in through a lead from this source. */
  async patientIdsFromSource(clinicId: string, sourceId: string) {
    const rows = await prisma.lead.findMany({ where: { clinicId, sourceId, convertedPatientId: { not: null } }, select: { convertedPatientId: true } });
    return new Set(rows.flatMap((r) => (r.convertedPatientId ? [r.convertedPatientId] : [])));
  },

  leadsBySource(clinicId: string, from: Date, to: Date) {
    return prisma.lead.findMany({ where: { clinicId, createdAt: { gte: from, lt: to } }, select: { status: true, source: { select: { name: true } } } });
  },

  miaDrafts(clinicId: string, from: Date, to: Date) {
    return prisma.miaDraft.findMany({
      where: { clinicId, OR: [{ createdAt: { gte: from, lt: to } }, { decidedAt: { gte: from, lt: to } }] },
      select: { status: true, handover: true, createdAt: true, decidedAt: true },
    });
  },

  /** Chat messages in [from, to), grouped by conversation in time order, for response times and after-hours counts. */
  messages(clinicId: string, from: Date, to: Date) {
    return prisma.message.findMany({
      where: { sentAt: { gte: from, lt: to }, conversation: { clinicId } },
      select: { conversationId: true, direction: true, sentAt: true },
      orderBy: [{ conversationId: "asc" }, { sentAt: "asc" }],
    });
  },

  dentists(clinicId: string) {
    return prisma.user.findMany({
      where: providerWhere(clinicId),
      select: { id: true, fullName: true, jobTitle: true },
      orderBy: { fullName: "asc" },
    });
  },

  chairs(clinicId: string) {
    return prisma.appointmentChair.findMany({ where: { clinicId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  },

  services(clinicId: string) {
    return prisma.service.findMany({ where: { clinicId, active: true, kind: "service" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  },

  leadSources(clinicId: string) {
    return prisma.leadSource.findMany({ where: { clinicId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  },

  /** Leads created in [from, to) with how far each has got: reached, booked, first visit done. */
  analyticsLeads(clinicId: string, from: Date, to: Date, reachedTypes: readonly string[]) {
    return prisma.lead.findMany({
      where: { clinicId, createdAt: { gte: from, lt: to } },
      select: {
        createdAt: true,
        status: true,
        attempts: true,
        appointmentId: true,
        source: { select: { name: true } },
        appointment: { select: { status: true } },
        contact: { select: { city: true } },
        leadActivities: { where: { activityType: { in: [...reachedTypes] } }, select: { activityType: true } },
      },
    });
  },

  /** Leads whose booked first visit was completed in [from, to). */
  leadsTreated(clinicId: string, from: Date, to: Date) {
    return prisma.lead.findMany({
      where: { clinicId, appointment: { status: "completed", startsAt: { gte: from, lt: to } } },
      select: { appointment: { select: { startsAt: true } } },
    });
  },

  /** Completed visits in [from, to), with the patient's HMO or payer. */
  completedVisits(clinicId: string, from: Date, to: Date) {
    return prisma.appointment.findMany({
      where: { clinicId, status: "completed", startsAt: { gte: from, lt: to } },
      select: { patientId: true, startsAt: true, patient: { select: { payer: { select: { name: true } } } } },
    });
  },

  patientsCreatedBefore(clinicId: string, before: Date) {
    return prisma.patient.findMany({ where: { clinicId, createdAt: { lt: before } }, select: { id: true, createdAt: true } });
  },

  async clinicName(clinicId: string) {
    const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { name: true } });
    return clinic?.name ?? "";
  },

  /** Front Desk Academy answers for drill days in [from, to), with who answered. */
  academyAnswers(clinicId: string, from: Date, to: Date) {
    return prisma.academyAnswer.findMany({
      where: { clinicId, day: { gte: from, lt: to } },
      select: { userId: true, day: true, questionId: true, correct: true, user: { select: { fullName: true } } },
    });
  },

  leadCalls(clinicId: string, from: Date, to: Date, activityTypes: readonly string[]) {
    return prisma.leadActivity.findMany({
      where: { activityType: { in: [...activityTypes] }, occurredAt: { gte: from, lt: to }, lead: { clinicId } },
      select: { actor: { select: { fullName: true } } },
    });
  },
};
