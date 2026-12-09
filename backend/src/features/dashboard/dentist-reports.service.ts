import "server-only";
import { addDays, clinicInstant, clinicToday, weekdayOf } from "@backend/config/clinic";
import { listAppointments } from "@backend/features/appointments/appointments.service";
import { lineRevenue, round2 } from "@backend/features/billing/billing.calc";
import { monthInstants } from "@backend/features/billing/reports/billing-reports.service";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { dentistReportQuerySchema } from "./dashboard.schema";
import { dashboardRepository } from "./dashboard.repository";
import { seesDentistMoney } from "./dashboard.service";
import type { DentistReport, FollowUpReport, ProceduresReport, ProductionReport } from "./dentist-reports.types";

const DAYS_PER_WEEK = 7;
// weekdayOf counts from Sunday; adding 6 makes Monday day 0.
const DAYS_TO_MONDAY = 6;
/** The weekly schedule prints Monday to Saturday. */
const WORK_DAYS = 6;
const FOLLOW_UP_DAYS = 30;
const RECALL_LOOKBACK_DAYS = 90;
const STILL_TO_COME = ["booked", "confirmed"];

type InvoiceLines = Awaited<ReturnType<typeof dashboardRepository.dentistInvoiceLines>>;

/** Revenue per line, as Billing reports it: the line total less the SC/PWD discount, without VAT. */
const lineNet = (item: InvoiceLines[number]["invoiceItems"][number]) => lineRevenue(item.lineTotal.toNumber(), item.discount.toNumber(), item.taxType);

export function productionRows(invoices: InvoiceLines): Pick<ProductionReport, "rows" | "total" | "invoiceCount"> {
  const byLabel = new Map<string, { qty: number; amount: number }>();
  for (const item of invoices.flatMap((inv) => inv.invoiceItems)) {
    const row = byLabel.get(item.description) ?? { qty: 0, amount: 0 };
    byLabel.set(item.description, { qty: row.qty + item.qty.toNumber(), amount: round2(row.amount + lineNet(item)) });
  }
  const rows = [...byLabel].map(([label, r]) => ({ label, ...r })).sort((a, b) => b.amount - a.amount);
  return { rows, total: round2(rows.reduce((n, r) => n + r.amount, 0)), invoiceCount: invoices.length };
}

export function procedureRows(invoices: InvoiceLines): Pick<ProceduresReport, "rows" | "total"> {
  const rows = invoices.flatMap((inv) =>
    inv.invoiceItems.map((item) => ({
      issuedAt: inv.issuedAt,
      invoiceNumber: inv.number,
      patientName: inv.patient.contact.fullName,
      description: item.description,
      qty: item.qty.toNumber(),
      amount: round2(lineNet(item)),
    })),
  );
  return { rows, total: round2(rows.reduce((n, r) => n + r.amount, 0)) };
}

/** Patients from recent visits, most recent visit each, who have nothing booked. */
export function dueBack(visits: Awaited<ReturnType<typeof dashboardRepository.completedVisitsWithPatient>>, booked: Set<string>): FollowUpReport["dueBack"] {
  const seen = new Map<string, FollowUpReport["dueBack"][number]>();
  for (const v of visits) {
    if (booked.has(v.patientId) || seen.has(v.patientId)) continue;
    seen.set(v.patientId, { patientId: v.patientId, patientName: v.patient.contact.fullName, phone: v.patient.contact.phone, lastVisit: v.startsAt, lastService: v.service?.name ?? null });
  }
  return [...seen.values()];
}

/** One printable report for the dentist dashboard: the dentist's own figures, or the clinic's for assistants. */
export async function getDentistReport(user: AuthUser, rawQuery: unknown, now = new Date()): Promise<DentistReport> {
  assertPermission(user, "dashboards.dentist");
  assertPermission(user, "appointments.read");
  const dentistId = recordScope(user).assigneeId;
  const today = clinicToday(now);
  const query = dentistReportQuerySchema.parse(rawQuery);
  const date = query.date ?? today;
  const month = query.month ?? today.slice(0, 7);
  const clinic = await settingsRepository.findClinicSettings(user.clinicId);
  if (!clinic) throw Errors.notFound("clinic");
  const base = { clinicName: clinic.name, dentistName: dentistId ? user.name : null };

  if (query.report === "day-sheet") {
    return { ...base, kind: "day-sheet", date, appointments: await listAppointments(user, { from: date, to: date }) };
  }
  if (query.report === "weekly-schedule") {
    const monday = addDays(date, -((weekdayOf(date) + DAYS_TO_MONDAY) % DAYS_PER_WEEK));
    const days = Array.from({ length: WORK_DAYS }, (_, i) => addDays(monday, i));
    return { ...base, kind: "weekly-schedule", days, appointments: await listAppointments(user, { from: days[0], to: days.at(-1) ?? monday }) };
  }
  if (query.report === "follow-up") {
    const to = addDays(today, FOLLOW_UP_DAYS);
    const [upcoming, visits] = await Promise.all([
      listAppointments(user, { from: today, to }),
      dashboardRepository.completedVisitsWithPatient(user.clinicId, dentistId, clinicInstant(addDays(today, -RECALL_LOOKBACK_DAYS)), clinicInstant(addDays(today, 1))),
    ]);
    const patientIds = [...new Set(visits.map((v) => v.patientId))];
    const booked = patientIds.length ? await dashboardRepository.patientsBookedFrom(user.clinicId, patientIds, now) : [];
    return {
      ...base,
      kind: "follow-up",
      from: today,
      to,
      upcoming: upcoming.filter((a) => STILL_TO_COME.includes(a.status)),
      dueBack: dueBack(visits, new Set(booked.map((b) => b.patientId))),
    };
  }

  if (!seesDentistMoney(user)) throw Errors.forbidden();
  const { from, to } = monthInstants(month);
  const invoices = await dashboardRepository.dentistInvoiceLines(user.clinicId, dentistId, from, to);
  if (query.report === "production") return { ...base, kind: "production", month, ...productionRows(invoices) };
  return { ...base, kind: "procedures", month, ...procedureRows(invoices) };
}
