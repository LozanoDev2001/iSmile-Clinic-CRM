import type { RevenueRow } from "@backend/features/billing/reports/billing-reports.types";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";

export type KpiFormat = "count" | "percent" | "seconds";

export interface ClinicKpi {
  key: string;
  label: string;
  /** Null when there is nothing to measure yet, e.g. a rate with no leads. */
  value: number | null;
  previous: number | null;
  format: KpiFormat;
  /** True when a falling value is good news (no-shows, response time). */
  lowerIsBetter: boolean;
  detail: string;
  info: string;
}

export interface ClinicKpis {
  days: number;
  /** True when the window is a custom from/to range rather than 7, 30 or 90 days. */
  custom: boolean;
  /** First and last clinic days in the window, YYYY-MM-DD. */
  from: string;
  to: string;
  kpis: ClinicKpi[];
}

/** A city or municipality on the map; only places with enough patients to stay anonymous are sent. */
export interface GeographyLocation {
  psgc: string;
  name: string;
  province: string;
  regionName: string;
  inside: boolean;
  lon: number;
  lat: number;
  /** Visited in the period plus registered by its end with no completed visit yet. */
  count: number;
  /** Of count, patients with no completed visit yet. */
  noVisit: number;
  /** Open leads created in the period who are not patients yet; not part of count. */
  leads: number;
  /** Patients in the previous window, or null when either window is too small to compare safely. */
  previous: number | null;
}

/** Unique patients by where they live: those with a completed visit in the dashboard period and those registered with no visit yet, plus open leads apart. */
export interface PatientGeography {
  days: number;
  custom: boolean;
  from: string;
  to: string;
  totals: {
    all: number;
    allPrevious: number;
    /** Of all, patients with no completed visit yet. */
    noVisit: number;
    inside: number;
    /** Includes outsideUnspecified. */
    outside: number;
    /** Outside Metro Manila with no city recorded, from before the city was asked. */
    outsideUnspecified: number;
    /** No location on record at all. */
    unknown: number;
    /** Open leads created in the period who are not patients yet, wherever they live; not part of the patient figures. */
    leads: number;
    /** Of leads, those inside Metro Manila. */
    leadsInside: number;
    /** Of leads, those with no recognised city, so on no map pin or ranking row. */
    leadsUnplaced: number;
  };
  /** Patients from places too small to show on their own, combined per side so no place can be singled out. */
  combined: { inside: number; outside: number; leads: number };
  locations: GeographyLocation[];
}

export interface SourceCount {
  /** Booking source code, e.g. "front_desk"; null for older bookings with none recorded. */
  source: string | null;
  count: number;
}

/** Front desk side panel numbers; null when the user cannot see that module. */
export interface FrontDeskWeek {
  appointments: number | null;
  newLeads: number | null;
  /** Leads over the same weekdays of last week, for the comparison. */
  newLeadsLastWeek: number | null;
}

export interface DayLeadPerformance {
  /** Clinic-local YYYY-MM-DD */
  date: string;
  total: number;
  converted: number;
  terminated: number;
}

export interface LeadPerformance {
  /** Clinic-local YYYY-MM-DD, inclusive: the dashboard KPI period. */
  from: string;
  to: string;
  /** True for a custom range, false for a preset "last N days" window. */
  custom: boolean;
  /** Every day of the period in order, zero-filled. */
  days: DayLeadPerformance[];
}

export interface MonthLeads {
  /** YYYY-MM */
  month: string;
  created: number;
  won: number;
}

export interface MonthMoney {
  /** YYYY-MM */
  month: string;
  /** Billed less VAT, void invoices left out. */
  revenue: number;
}

export interface NewBooking {
  id: string;
  startsAt: Date;
  endsAt: Date;
  patientName: string;
  serviceName: string | null;
  bookingSource: string | null;
  bookedAt: Date;
  bookedBy: string | null;
}

/** Per day of the month (index 0 is the 1st): net revenue and completed visits. */
export interface MonthDaily {
  month: string;
  revenue: number[];
  visits: number[];
}

/** True for a dentist seeing only their own patients; false for clinic-wide viewers such as assistants. */
interface DentistView {
  ownOnly: boolean;
}

export interface DentistToday extends DentistView {
  /** Clinic-local YYYY-MM-DD. */
  date: string;
  today: CalendarAppointment[];
  week: { booked: number; toConfirm: number };
  inChair: { appointment: CalendarAppointment; lastVisit: { at: Date; service: string | null } | null } | null;
  /** The first booked visit after today, for when nobody else is due today. */
  nextLater: CalendarAppointment | null;
  /** Clinic-local minutes after midnight when the data was read. */
  nowMinutes: number;
}

export interface DentistMonths extends DentistView {
  /** Revenue is shown only for the dentist's own production or to billing staff. */
  showsRevenue: boolean;
  dayOfMonth: number;
  thisMonth: MonthDaily;
  lastMonth: MonthDaily;
}

export interface DentistSchedule extends DentistView {
  /** The anchor day: opening hours and open slots are for this date. */
  date: string;
  isToday: boolean;
  appointments: CalendarAppointment[];
  /** Opening hours in minutes after midnight; null when the clinic is closed. */
  hours: { open: number; close: number } | null;
  /** Free 30-minute starts on the anchor day, for a dentist viewing their own schedule. */
  openSlots: number[];
  nowMinutes: number;
}

/** Counts shown on the side menu, keyed by navigation module. */
export type NavBadges = Partial<Record<string, number>>;

export interface FollowUp {
  appointmentId: string;
  patientName: string;
  serviceName: string | null;
  startsAt: Date;
  /** When the reminder is due: one day before the visit. */
  remindAt: Date;
  overdue: boolean;
}

export interface FrontDeskFollowUps {
  items: FollowUp[];
  total: number;
  overdue: number;
}

export interface FrontDeskMoney {
  trend: MonthMoney[];
  topTreatments: RevenueRow[];
}

export interface DentistProduction {
  name: string;
  visits: number;
  revenue: number;
}

export interface OwnerMonth {
  month: string;
  /** Oldest first; the last entry is the current month. */
  trend: MonthMoney[];
  visits: number;
  patientsSeen: number;
  team: DentistProduction[];
}
