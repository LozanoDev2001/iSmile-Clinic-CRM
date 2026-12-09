import { clinicToday } from "@/config/clinic";

/** A reporting period as ISO dates (YYYY-MM-DD). */
export interface ReportPeriod {
  from: string;
  to: string;
}

const longDate = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const stampFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

export const formatDay = (d: string) => longDate.format(new Date(`${d}T00:00:00Z`));
export const periodText = (r: ReportPeriod) => (r.from === r.to ? formatDay(r.from) : `${formatDay(r.from)} – ${formatDay(r.to)}`);
export const formatStamp = (d: Date) => stampFormat.format(d);

/** A YYYY-MM month from its first day to its last, or to today while it is still running. */
export function monthPeriod(month: string): ReportPeriod {
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  const today = clinicToday();
  return { from: `${month}-01`, to: lastDay < today ? lastDay : today };
}

/** "Monthly-Sales-Report_2026-11-01_2026-11-30"; the browser adds ".pdf" when saving. */
export function pdfFileName(title: string, period: ReportPeriod) {
  const name = title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${name}_${period.from}_${period.to}`;
}
