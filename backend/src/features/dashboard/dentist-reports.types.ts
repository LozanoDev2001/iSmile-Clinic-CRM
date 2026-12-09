import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";

export const DENTIST_REPORTS = ["day-sheet", "weekly-schedule", "production", "procedures", "follow-up"] as const;
export type DentistReportKey = (typeof DENTIST_REPORTS)[number];

interface ReportBase {
  clinicName: string;
  /** Null when the viewer sees every dentist, e.g. an assistant. */
  dentistName: string | null;
}

export interface DaySheetReport extends ReportBase {
  kind: "day-sheet";
  date: string;
  appointments: CalendarAppointment[];
}

export interface WeeklyScheduleReport extends ReportBase {
  kind: "weekly-schedule";
  /** Monday to Saturday, clinic-local YYYY-MM-DD. */
  days: string[];
  appointments: CalendarAppointment[];
}

export interface ProductionReport extends ReportBase {
  kind: "production";
  month: string;
  /** Net of discounts, before VAT, grouped by treatment, largest first. */
  rows: { label: string; qty: number; amount: number }[];
  total: number;
  invoiceCount: number;
}

export interface ProceduresReport extends ReportBase {
  kind: "procedures";
  month: string;
  rows: { issuedAt: Date; invoiceNumber: string; patientName: string; description: string; qty: number; amount: number }[];
  total: number;
}

export interface FollowUpReport extends ReportBase {
  kind: "follow-up";
  from: string;
  to: string;
  /** Visits in the next 30 days that are booked or confirmed. */
  upcoming: CalendarAppointment[];
  /** Patients seen in the last 90 days who have nothing booked. */
  dueBack: { patientId: string; patientName: string; phone: string | null; lastVisit: Date; lastService: string | null }[];
}

export type DentistReport = DaySheetReport | WeeklyScheduleReport | ProductionReport | ProceduresReport | FollowUpReport;
