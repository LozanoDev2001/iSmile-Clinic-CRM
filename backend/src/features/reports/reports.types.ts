import type { z } from "zod";
import type { PaymentMethod } from "@backend/features/billing/billing.types";
import type { ANALYTICS_CHARTS, ANALYTICS_SPANS, COMPARE_MODES, RANGE_PRESETS, reportFiltersSchema } from "./reports.schema";

export type RangePreset = (typeof RANGE_PRESETS)[number];
export type CompareMode = (typeof COMPARE_MODES)[number];
/** Bar size of the revenue chart. */
export type ChartUnit = "week" | "month";
export type ReportFilters = z.output<typeof reportFiltersSchema>;

export interface NamedOption {
  id: string;
  name: string;
}

/** What the filter bar can offer. */
export interface ReportFilterOptions {
  dentists: NamedOption[];
  services: NamedOption[];
  sources: NamedOption[];
  methods: PaymentMethod[];
}

export type KpiKey = "revenue" | "collections" | "receivables" | "new_patients" | "returning_patients" | "appointments" | "completion_rate" | "no_show_rate";

export interface OverviewKpi {
  key: KpiKey;
  label: string;
  /** null when it can't be worked out, e.g. a rate with nothing to divide by. */
  value: number | null;
  previous: number | null;
  format: "peso" | "count" | "percent";
  /** Which direction is good news; a falling no-show rate is an improvement. */
  better: "up" | "down";
  definition: string;
  href: string | null;
}

export interface RevenuePoint {
  key: string;
  from: string;
  to: string;
  /** Amount due on invoices issued in the bucket, VAT included. */
  billed: number;
  /** Payments received in the bucket. */
  collected: number;
  /** What is still unpaid today on the bucket's invoices. */
  outstanding: number;
  /** Billed in the matching bucket of the comparison period. */
  previousBilled: number;
}

/** A Mia figure: measured from records, or estimated from a stated assumption. */
export interface MiaMetric {
  label: string;
  value: number | null;
  format: "count" | "minutes" | "hours";
  kind: "measured" | "estimate";
}

export interface MiaImpact {
  metrics: MiaMetric[];
  /** Figures the CRM has no records for yet, named so nobody mistakes a blank for zero. */
  unavailable: string[];
  assumption: string;
  /** Whether Mia is connected now; the figures are historical either way. */
  connected: boolean;
}

export interface SourceRow {
  label: string;
  patients: number;
  share: number;
  /** Revenue in the period from these patients' invoices. */
  revenue: number;
  /** Won ÷ leads received from the source in the period; null without leads. */
  conversion: number | null;
}

export interface ChannelRow {
  source: string;
  appointments: number;
  share: number;
  completed: number;
}

export interface UtilisationRow {
  id: string;
  name: string;
  detail: string | null;
  availableHours: number;
  bookedHours: number;
  occupiedHours: number;
  /** Booked ÷ available; null with no opening hours in the period. */
  utilisation: number | null;
  level: "low" | "normal" | "high" | null;
}

export interface OverviewReport {
  range: { from: string; to: string };
  compare: { from: string; to: string; mode: CompareMode };
  chartUnit: ChartUnit;
  kpis: OverviewKpi[];
  revenue: RevenuePoint[];
  mia: MiaImpact;
  sources: SourceRow[];
  channels: ChannelRow[];
  dentists: UtilisationRow[];
  /** null when the clinic has no chairs set up, so chair use can't be measured. */
  chairs: UtilisationRow[] | null;
  generatedAt: Date;
}

export interface Bar {
  label: string;
  value: number;
}

export interface SalesRow {
  label: string;
  invoices: number;
  billed: number;
}

export interface SalesInvoiceRow {
  id: string;
  number: string;
  issuedAt: Date;
  patient: string;
  patientNo: string;
  dentist: string | null;
  payer: string;
  services: string;
  total: number;
  paid: number;
  balance: number;
  status: string;
}

export interface SalesReport {
  month: string;
  invoiceCount: number;
  gross: number;
  discounts: number;
  vat: number;
  total: number;
  collected: number;
  unpaid: number;
  byDentist: SalesRow[];
  byPayer: SalesRow[];
  byMethod: Bar[];
  invoices: SalesInvoiceRow[];
}

export interface LeadsSourceRow {
  source: string;
  received: number;
  won: number;
  lost: number;
  value: number;
}

export interface LeadsReport {
  month: string;
  received: number;
  won: number;
  lost: number;
  /** Won ÷ (won + lost); null when nothing closed. */
  winRate: number | null;
  wonValue: number;
  previous: { month: string; received: number; won: number; lost: number; wonValue: number };
  /** Leads received this month that are still open. */
  stillOpen: number;
  /** Average days from enquiry to won, for leads won this month; null when none. */
  avgDaysToWin: number | null;
  bySource: LeadsSourceRow[];
  byStaff: LeadsStaffRow[];
  lostReasons: Bar[];
  /** How far this month's leads have got: received, assigned, reached, consult booked, won. */
  funnel: Bar[];
}

export interface LeadsStaffRow {
  name: string;
  assigned: number;
  calls: number;
  won: number;
  lost: number;
  value: number;
}

export type AnalyticsSpan = (typeof ANALYTICS_SPANS)[number];
export type AnalyticsChartId = (typeof ANALYTICS_CHARTS)[number];
export type AnalyticsUnit = "day" | "week" | "month";

/** One column; `second` is the stacked part for two-series charts. */
export interface AnalyticsPoint {
  key: string;
  from: string;
  to: string;
  value: number;
  second?: number;
}

export type AnalyticsData =
  | { kind: "columns"; points: AnalyticsPoint[] }
  | { kind: "rows"; rows: Bar[] }
  | { kind: "unavailable"; reason: string };

export interface PatientAnalytics {
  span: AnalyticsSpan;
  range: { from: string; to: string };
  unit: AnalyticsUnit;
  leads: number;
  chart: AnalyticsChartId;
  data: AnalyticsData;
}

export type CooCompare = "previous_month" | "previous_year";
export type CooKpiKey = "new_leads" | "booking_rate" | "no_show_rate" | "response_minutes" | "referrals";

/** One scorecard line against the comparison month; `value` is null when there is nothing to measure. */
export interface CooKpi {
  key: CooKpiKey;
  label: string;
  value: number | null;
  previous: number | null;
  better: "up" | "down";
  format: "count" | "percent" | "minutes";
  detail: string;
}

export interface CooFunnel {
  source: string;
  leads: number;
  contacted: number;
  booked: number;
  treated: number;
}

export interface CooReport {
  month: string;
  months: string[];
  compare: CooCompare;
  compareMonth: string;
  toDate: boolean;
  clinicName: string;
  preparedFor: string;
  generatedAt: Date;
  focus: { value: number | null; previous: number | null; booked: number; leads: number; trend: { month: string; value: number | null }[] };
  kpis: CooKpi[];
  production: { value: number; previous: number };
  sources: { label: string; current: number; previous: number }[];
  cities: Bar[];
  funnels: CooFunnel[];
  training: {
    drills: number;
    answers: number;
    accuracy: number | null;
    safetyMisses: number;
    byStaff: { name: string; correct: number; answered: number }[];
    byTopic: { topic: string; correct: number; answered: number }[];
  };
}

export type ConsultantSpan = "7d" | "30d" | "90d" | "custom";
export type ConsultantKey = "leads" | "booking_rate" | "conversion" | "no_show_rate" | "response_minutes" | "production";

/** One figure for the period and the same number of days before it. */
export interface ConsultantMetric {
  key: ConsultantKey;
  label: string;
  value: number | null;
  previous: number | null;
  format: "count" | "percent" | "minutes" | "peso";
  better: "up" | "down";
}

export interface ConsultantReport {
  span: ConsultantSpan;
  range: { from: string; to: string };
  previous: { from: string; to: string };
  metrics: ConsultantMetric[];
  /** Figures that moved the better way, biggest relative move first. */
  strengths: ConsultantMetric[];
  /** Figures that moved the worse way, biggest relative move first. */
  watch: ConsultantMetric[];
  miaConnected: boolean;
}

export interface ConsultantAdvice {
  actions: { metric: string; action: string }[];
}

export interface ServiceRevenueRow {
  label: string;
  /** Units invoiced (procedures for dental services). */
  count: number;
  /** After discounts, without VAT. */
  revenue: number;
}

export interface ServiceBookingRow {
  label: string;
  bookings: number;
  /** Share of the month's bookings that included this service, 0–1. */
  share: number;
  bookedMinutes: number;
  averageMinutes: number;
}

/** Monthly figures by service, category and dentist; revenue comes from issued invoices, bookings from the calendar. */
export interface ServicesReport {
  month: string;
  revenue: number;
  procedures: number;
  byService: ServiceRevenueRow[];
  byCategory: ServiceRevenueRow[];
  byDentist: ServiceRevenueRow[];
  payerMix: { label: string; invoices: number; total: number }[];
  bookings: { total: number; averageMinutes: number; byService: ServiceBookingRow[] };
}
