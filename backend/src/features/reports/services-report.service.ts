import "server-only";
import { clinicInstant, clinicToday } from "@backend/config/clinic";
import { lineRevenue, round2 } from "@backend/features/billing/billing.calc";
import { loadTreatmentCategories } from "@backend/features/catalog/catalog.service";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { monthQuerySchema } from "./reports.schema";
import { reportsRepository } from "./reports.repository";
import { addMonths } from "./reports.service";
import type { ServiceBookingRow, ServiceRevenueRow, ServicesReport } from "./reports.types";
import { BILLING_ENABLED } from "@backend/config/features";

const NO_DENTIST = "No dentist";
const UNCATEGORIZED = "Uncategorized";
const NOT_SERVICES = "Medicines and products";
const MS_PER_MINUTE = 60_000;

const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

/** Adds one line to a label's running count and revenue. */
function add(rows: Map<string, ServiceRevenueRow>, label: string, count: number, revenue: number) {
  const row = rows.get(label) ?? { label, count: 0, revenue: 0 };
  row.count += count;
  row.revenue = round2(row.revenue + revenue);
  rows.set(label, row);
}

const byRevenue = (rows: Map<string, ServiceRevenueRow>) => [...rows.values()].sort((a, b) => b.revenue - a.revenue || b.count - a.count);

export async function getServicesReport(user: AuthUser, rawQuery: unknown): Promise<ServicesReport> {
  assertPermission(user, "reports.read");
  const month = monthQuerySchema.parse(rawQuery).month ?? clinicToday().slice(0, 7);
  const from = clinicInstant(`${month}-01`);
  const to = clinicInstant(`${addMonths(month, 1)}-01`);
  const [invoices, appointments, categories] = await Promise.all([
    // Invoice figures are left out while billing is off; bookings still come from the calendar.
    BILLING_ENABLED ? reportsRepository.serviceInvoices(user.clinicId, from, to) : [],
    reportsRepository.serviceAppointments(user.clinicId, from, to),
    loadTreatmentCategories(user.clinicId),
  ]);
  const categoryLabel = new Map(categories.map((c) => [c.key, c.label]));

  const byService = new Map<string, ServiceRevenueRow>();
  const byCategory = new Map<string, ServiceRevenueRow>();
  const byDentist = new Map<string, ServiceRevenueRow>();
  let procedures = 0;
  for (const invoice of invoices) {
    const dentist = invoice.dentist?.fullName ?? invoice.appointment?.dentist?.fullName ?? NO_DENTIST;
    for (const line of invoice.invoiceItems) {
      const qty = line.qty.toNumber();
      const revenue = lineRevenue(line.lineTotal.toNumber(), line.discount.toNumber(), line.taxType);
      const isService = line.service?.kind === "service";
      const category = !isService ? NOT_SERVICES : ((line.service?.categoryKey && categoryLabel.get(line.service.categoryKey)) ?? UNCATEGORIZED);
      add(byService, line.service?.name ?? line.description, qty, revenue);
      add(byCategory, category, qty, revenue);
      add(byDentist, dentist, isService ? qty : 0, revenue);
      if (isService) procedures += qty;
    }
  }

  // HMO bills are those where the HMO pays a share; the rest are paid by the patient.
  const hmo = invoices.filter((i) => i.hmoDue.toNumber() > 0);
  const self = invoices.filter((i) => i.hmoDue.toNumber() <= 0);
  const payerMix = [
    { label: "HMO", invoices: hmo.length, total: sum(hmo.map((i) => i.grandTotal.toNumber())) },
    { label: "Self-paying", invoices: self.length, total: sum(self.map((i) => i.grandTotal.toNumber())) },
  ];

  const minutesOf = (a: { startsAt: Date; endsAt: Date }) => Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / MS_PER_MINUTE);
  const booked = new Map<string, { bookings: number; minutes: number }>();
  for (const a of appointments) {
    for (const name of new Set(a.services.map((s) => s.service.name))) {
      const row = booked.get(name) ?? { bookings: 0, minutes: 0 };
      row.bookings += 1;
      row.minutes += minutesOf(a);
      booked.set(name, row);
    }
  }
  const bookingRows: ServiceBookingRow[] = [...booked.entries()]
    .map(([label, r]) => ({ label, bookings: r.bookings, share: appointments.length ? r.bookings / appointments.length : 0, bookedMinutes: r.minutes, averageMinutes: Math.round(r.minutes / r.bookings) }))
    .sort((a, b) => b.bookings - a.bookings || a.label.localeCompare(b.label));
  const totalMinutes = appointments.reduce((n, a) => n + minutesOf(a), 0);

  return {
    month,
    revenue: sum([...byService.values()].map((r) => r.revenue)),
    procedures,
    byService: byRevenue(byService),
    byCategory: byRevenue(byCategory),
    byDentist: byRevenue(byDentist),
    payerMix,
    bookings: { total: appointments.length, averageMinutes: appointments.length ? Math.round(totalMinutes / appointments.length) : 0, byService: bookingRows },
  };
}
