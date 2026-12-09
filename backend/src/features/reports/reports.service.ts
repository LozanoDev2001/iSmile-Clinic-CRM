import "server-only";
import { clinicInstant, clinicToday } from "@backend/config/clinic";
import { round2 } from "@backend/features/billing/billing.calc";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { monthQuerySchema } from "./reports.schema";
import { reportsRepository } from "./reports.repository";
import type { Bar, LeadsReport, SalesReport, SalesRow } from "./reports.types";
import { Errors } from "@backend/lib/errors/app-error";
import { BILLING_ENABLED } from "@backend/config/features";

const UNKNOWN_SOURCE = "Unknown platform";
const NO_DENTIST = "No dentist";

/** "YYYY-MM" shifted by whole months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

const startOf = (month: string) => clinicInstant(`${month}-01`);

type InvoiceRow = Awaited<ReturnType<typeof reportsRepository.invoices>>[number];

const active = (rows: InvoiceRow[]) => rows.filter((i) => i.status !== "void");
const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
const paidOn = (i: InvoiceRow) => sum(i.paymentAllocations.filter((a) => a.payment.status === "posted").map((a) => a.amount.toNumber()));

function tally<T>(items: T[], key: (item: T) => string, value: (item: T) => number = () => 1): Bar[] {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(key(item), (totals.get(key(item)) ?? 0) + value(item));
  return [...totals].map(([label, v]) => ({ label, value: round2(v) })).sort((a, b) => b.value - a.value);
}

function payerLabel(i: InvoiceRow) {
  if (i.discountType === "sc") return "Senior citizen";
  if (i.discountType === "pwd") return "PWD";
  return i.payer?.name ?? "Self-pay";
}

function salesRows(invoices: InvoiceRow[], key: (i: InvoiceRow) => string): SalesRow[] {
  const rows = new Map<string, SalesRow>();
  for (const i of invoices) {
    const label = key(i);
    const row = rows.get(label) ?? { label, invoices: 0, billed: 0 };
    row.invoices += 1;
    row.billed = round2(row.billed + i.grandTotal.toNumber());
    rows.set(label, row);
  }
  return [...rows.values()].sort((a, b) => b.billed - a.billed);
}

/** The signed-in user's clinic name, for report headers. */
export async function getReportClinicName(user: AuthUser): Promise<string> {
  assertPermission(user, "reports.read");
  return reportsRepository.clinicName(user.clinicId);
}

export async function getSalesReport(user: AuthUser, rawQuery: unknown): Promise<SalesReport> {
  assertPermission(user, "reports.read");
  if (!BILLING_ENABLED) throw Errors.notFound("report");
  const month = monthQuerySchema.parse(rawQuery).month ?? clinicToday().slice(0, 7);
  const from = startOf(month);
  const to = startOf(addMonths(month, 1));
  const [all, payments] = await Promise.all([reportsRepository.invoices(user.clinicId, from, to), reportsRepository.payments(user.clinicId, from, to)]);
  const issued = active(all);
  return {
    month,
    invoiceCount: issued.length,
    gross: sum(issued.map((i) => i.subtotal.toNumber())),
    discounts: sum(issued.map((i) => i.discountTotal.toNumber())),
    vat: sum(issued.map((i) => i.taxTotal.toNumber())),
    total: sum(issued.map((i) => i.grandTotal.toNumber())),
    collected: sum(payments.map((p) => p.amount.toNumber())),
    unpaid: sum(issued.map((i) => Math.max(0, i.grandTotal.toNumber() - i.hmoDue.toNumber() - paidOn(i)))),
    byDentist: salesRows(issued, (i) => i.appointment?.dentist?.fullName ?? NO_DENTIST),
    byPayer: salesRows(issued, payerLabel),
    byMethod: tally(payments, (p) => p.method, (p) => p.amount.toNumber()),
    invoices: all.map((i) => {
      const total = i.grandTotal.toNumber();
      const paid = paidOn(i);
      return {
        id: i.id,
        number: i.number,
        issuedAt: i.issuedAt,
        patient: i.patient.contact.fullName,
        patientNo: i.patient.patientNo,
        dentist: i.appointment?.dentist?.fullName ?? null,
        payer: payerLabel(i),
        services: i.invoiceItems.map((it) => it.description).join(", "),
        total,
        paid,
        balance: i.status === "void" ? 0 : Math.max(0, round2(total - i.hmoDue.toNumber() - paid)),
        status: i.status,
      };
    }),
  };
}

/** Lead activity types that record a phone call with the lead. */
const CALL_ACTIVITIES = ["retry", "follow_up", "book_consult"] as const;
/** Lead activity types that mean the clinic got through to the lead. */
export const REACHED_ACTIVITIES = ["follow_up", "book_consult", "plan_sent", "won"] as const;
const FUNNEL_ACTIVITIES = ["assign", ...REACHED_ACTIVITIES] as const;
const MS_PER_DAY = 86_400_000;
const UNASSIGNED = "Unassigned";

type ClosedLead = Awaited<ReturnType<typeof reportsRepository.leadsClosed>>[number];
// Deal value comes from prices, so it reads as zero while billing is off.
const leadValue = (l: ClosedLead) => (BILLING_ENABLED ? (l.wonValue?.toNumber() ?? 0) : 0);
const wonValueOf = (leads: ClosedLead[]) => sum(leads.filter((l) => l.status === "won").map(leadValue));

export async function getLeadsReport(user: AuthUser, rawQuery: unknown): Promise<LeadsReport> {
  assertPermission(user, "reports.read");
  const month = monthQuerySchema.parse(rawQuery).month ?? clinicToday().slice(0, 7);
  const previousMonth = addMonths(month, -1);
  const from = startOf(month);
  const to = startOf(addMonths(month, 1));
  const previousFrom = startOf(previousMonth);
  const [created, closed, calls, previousReceived, previousClosed] = await Promise.all([
    reportsRepository.leadsCreated(user.clinicId, from, to, FUNNEL_ACTIVITIES),
    reportsRepository.leadsClosed(user.clinicId, from, to),
    reportsRepository.leadCalls(user.clinicId, from, to, CALL_ACTIVITIES),
    reportsRepository.leadsCreatedCount(user.clinicId, previousFrom, from),
    reportsRepository.leadsClosed(user.clinicId, previousFrom, from),
  ]);
  const won = closed.filter((l) => l.status === "won");
  const lost = closed.filter((l) => l.status === "lost");
  const sourceOf = (l: { source: { name: string } | null }) => l.source?.name ?? UNKNOWN_SOURCE;
  const staffOf = (l: { assignedTo: { fullName: string } | null }) => l.assignedTo?.fullName ?? UNASSIGNED;

  const did = (l: (typeof created)[number], types: readonly string[]) => l.leadActivities.some((a) => types.includes(a.activityType));
  const reached = created.filter((l) => l.status === "won" || did(l, REACHED_ACTIVITIES));
  const assigned = created.filter((l) => l.assignedTo || did(l, FUNNEL_ACTIVITIES));
  const consult = created.filter((l) => l.appointmentId || did(l, ["book_consult"]));
  const daysToWin = won.flatMap((l) => (l.closedAt ? [(l.closedAt.getTime() - l.createdAt.getTime()) / MS_PER_DAY] : []));

  const sources = new Set([...created.map(sourceOf), ...closed.map(sourceOf)]);
  const callers = calls.flatMap((c) => (c.actor ? [c.actor.fullName] : []));
  const staff = new Set([...created.flatMap((l) => (l.assignedTo ? [l.assignedTo.fullName] : [])), ...closed.map(staffOf), ...callers]);
  return {
    month,
    received: created.length,
    won: won.length,
    lost: lost.length,
    winRate: closed.length ? round2((won.length / closed.length) * 100) : null,
    wonValue: wonValueOf(closed),
    previous: {
      month: previousMonth,
      received: previousReceived,
      won: previousClosed.filter((l) => l.status === "won").length,
      lost: previousClosed.filter((l) => l.status === "lost").length,
      wonValue: wonValueOf(previousClosed),
    },
    stillOpen: created.filter((l) => l.status === "open").length,
    avgDaysToWin: daysToWin.length ? round2(daysToWin.reduce((a, b) => a + b, 0) / daysToWin.length) : null,
    funnel: [
      { label: "Leads received", value: created.length },
      { label: "Assigned to call", value: assigned.length },
      { label: "Reached by phone", value: reached.length },
      { label: "Consult booked", value: consult.length },
      { label: "Won", value: created.filter((l) => l.status === "won").length },
    ],
    bySource: [...sources]
      .map((source) => ({
        source,
        received: created.filter((l) => sourceOf(l) === source).length,
        won: won.filter((l) => sourceOf(l) === source).length,
        lost: lost.filter((l) => sourceOf(l) === source).length,
        value: sum(won.filter((l) => sourceOf(l) === source).map(leadValue)),
      }))
      .sort((a, b) => b.received - a.received),
    byStaff: [...staff]
      .map((name) => ({
        name,
        assigned: created.filter((l) => l.assignedTo?.fullName === name).length,
        calls: callers.filter((c) => c === name).length,
        won: won.filter((l) => staffOf(l) === name).length,
        lost: lost.filter((l) => staffOf(l) === name).length,
        value: wonValueOf(closed.filter((l) => staffOf(l) === name)),
      }))
      .sort((a, b) => b.assigned - a.assigned || b.won - a.won),
    lostReasons: tally(lost, (l) => l.closedReason ?? "No reason given"),
  };
}
