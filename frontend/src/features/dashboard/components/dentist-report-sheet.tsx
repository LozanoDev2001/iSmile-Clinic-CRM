import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { clinicDateOf, clinicMinutesOf } from "@/config/clinic";
import { SOURCE_LABELS, STATUS_META, formatMinutes } from "@/features/appointments/calendar-state";
import { DownloadPdfButton } from "@/features/reports/components/download-pdf-button";
import { monthPeriod, pdfFileName, type ReportPeriod } from "@/features/reports/report-pdf";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";
import type { DentistReport, FollowUpReport, ProceduresReport, ProductionReport, WeeklyScheduleReport } from "@backend/features/dashboard/dentist-reports.types";
import { minutesBetween } from "../dentist-selectors";
import { fullPeso, longDate, shortDate } from "../format";

const SOURCE_NAMES = new Map<string, string>(Object.entries(SOURCE_LABELS));
const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const monthOf = (month: string) => monthTitle.format(new Date(`${month}-01T00:00:00Z`));
const timeOf = (at: Date) => formatMinutes(clinicMinutesOf(at));
const qtyFormat = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });

const th = "border-b border-[#D5DCE5] px-2 py-2 text-left text-[11px] font-medium tracking-[0.04em] text-[#5E6B7E] uppercase";
const td = "border-b border-[#EDF0F4] px-2 py-2 align-top";
const empty = "rounded-xl bg-[#F4F6FA] px-3.5 py-4 text-[13px] text-[#5E6B7E]";

export const REPORT_TITLES: Record<DentistReport["kind"], string> = {
  "day-sheet": "Day sheet",
  "weekly-schedule": "Weekly schedule",
  production: "Production and fee statement",
  procedures: "Procedures log",
  "follow-up": "Follow-up and recall list",
};

/** The sheet's dates as ISO days, for the PDF file name. */
function isoPeriod(report: DentistReport): ReportPeriod {
  switch (report.kind) {
    case "day-sheet":
      return { from: report.date, to: report.date };
    case "weekly-schedule":
      return { from: report.days[0], to: report.days.at(-1) ?? report.days[0] };
    case "production":
    case "procedures":
      return monthPeriod(report.month);
    case "follow-up":
      return { from: report.from, to: report.to };
  }
}

function period(report: DentistReport) {
  switch (report.kind) {
    case "day-sheet":
      return longDate(report.date);
    case "weekly-schedule":
      return `Week of ${shortDate(report.days[0])} to ${shortDate(report.days.at(-1) ?? report.days[0])}`;
    case "production":
    case "procedures":
      return monthOf(report.month);
    case "follow-up":
      return `${shortDate(report.from)} to ${shortDate(report.to)}`;
  }
}

function DaySheet({ appointments }: { appointments: CalendarAppointment[] }) {
  return (
    <>
      {appointments.length ? (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {["Time", "Patient", "Treatment", "Length", "Status", "Notes"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {appointments.map((a) => (
              <tr key={a.id}>
                <td className={`${td} whitespace-nowrap tabular-nums`}>{timeOf(a.startsAt)}</td>
                <td className={td}>
                  {a.patient.name}
                  <span className="block text-[11px] text-[#5E6B7E]">
                    {a.patient.patientNo}
                    {a.patient.payerName ? ` · ${a.patient.payerName}` : ""}
                  </span>
                </td>
                <td className={td}>{a.service?.name ?? "—"}</td>
                <td className={`${td} whitespace-nowrap`}>{minutesBetween(a.startsAt, a.endsAt)} min</td>
                <td className={td}>{STATUS_META[a.status].label}</td>
                <td className={`${td} min-w-40`}>{a.notes ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={empty}>No appointments on this day.</p>
      )}
      <div className="grid grid-cols-2 gap-10 pt-10 text-xs text-[#5E6B7E]">
        {["Dentist", "Front desk"].map((who) => (
          <div key={who} className="flex flex-col gap-1">
            <span className="h-8 border-b border-[#9AA6B6]" />
            {who} · signature and date
          </div>
        ))}
      </div>
    </>
  );
}

function WeeklySchedule({ report }: { report: WeeklyScheduleReport }) {
  return (
    <>
      <div className="grid grid-cols-6 gap-2 print:gap-1">
        {report.days.map((day) => {
          const list = report.appointments.filter((a) => clinicDateOf(a.startsAt) === day);
          return (
            <div key={day} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-[#E3E7ED] p-2">
              <span className="text-[13px] font-medium">{shortDate(day)}</span>
              <span className="text-[11px] text-[#5E6B7E]">
                {list.length} {list.length === 1 ? "appointment" : "appointments"}
              </span>
              {list.map((a) => (
                <span key={a.id} className="border-t border-[#EDF0F4] pt-1 text-[11px] leading-snug">
                  <span className="font-medium tabular-nums">{timeOf(a.startsAt)}</span> {a.patient.name}
                  <span className="block text-[#5E6B7E]">{a.service?.name ?? "—"}</span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Production({ report }: { report: ProductionReport }) {
  return (
    <>
      {report.rows.length ? (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className={th}>Treatment</th>
              <th className={`${th} text-right`}>Qty</th>
              <th className={`${th} text-right`}>Net amount</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <tr key={r.label}>
                <td className={td}>{r.label}</td>
                <td className={`${td} text-right tabular-nums`}>{qtyFormat.format(r.qty)}</td>
                <td className={`${td} text-right tabular-nums`}>{fullPeso(r.amount)}</td>
              </tr>
            ))}
            <tr className="font-medium">
              <td className="px-2 py-2">Total from {report.invoiceCount} invoices</td>
              <td />
              <td className="px-2 py-2 text-right tabular-nums">{fullPeso(report.total)}</td>
            </tr>
          </tbody>
        </table>
      ) : (
        <p className={empty}>No invoices for these visits this month.</p>
      )}
      <p className="text-xs text-[#5E6B7E]">Net of senior citizen and PWD discounts, without VAT, the same as Billing › Reports › Revenue. The professional fee is added once the clinic sets its fee rule.</p>
    </>
  );
}

function Procedures({ report }: { report: ProceduresReport }) {
  if (!report.rows.length) return <p className={empty}>No procedures billed this month.</p>;
  return (
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr>
          {["Date", "Invoice", "Patient", "Procedure or item"].map((h) => (
            <th key={h} className={th}>
              {h}
            </th>
          ))}
          <th className={`${th} text-right`}>Qty</th>
          <th className={`${th} text-right`}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {report.rows.map((r, i) => (
          <tr key={`${r.invoiceNumber}-${i}`}>
            <td className={`${td} whitespace-nowrap`}>{shortDate(clinicDateOf(r.issuedAt))}</td>
            <td className={`${td} whitespace-nowrap`}>{r.invoiceNumber}</td>
            <td className={td}>{r.patientName}</td>
            <td className={td}>{r.description}</td>
            <td className={`${td} text-right tabular-nums`}>{qtyFormat.format(r.qty)}</td>
            <td className={`${td} text-right tabular-nums`}>{fullPeso(r.amount)}</td>
          </tr>
        ))}
        <tr className="font-medium">
          <td className="px-2 py-2" colSpan={5}>
            {report.rows.length} lines
          </td>
          <td className="px-2 py-2 text-right tabular-nums">{fullPeso(report.total)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function FollowUp({ report }: { report: FollowUpReport }) {
  return (
    <>
      <h2 className="text-base font-medium">Visits booked in the next 30 days</h2>
      {report.upcoming.length ? (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {["Date", "Patient", "Treatment", "Status", "Booked via"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.upcoming.map((a) => (
              <tr key={a.id}>
                <td className={`${td} whitespace-nowrap`}>
                  {shortDate(clinicDateOf(a.startsAt))}, {timeOf(a.startsAt)}
                </td>
                <td className={td}>
                  {a.patient.name}
                  {a.patient.phone ? <span className="block text-[11px] text-[#5E6B7E]">{a.patient.phone}</span> : null}
                </td>
                <td className={td}>{a.service?.name ?? "—"}</td>
                <td className={td}>{STATUS_META[a.status].label}</td>
                <td className={td}>{a.bookingSource ? (SOURCE_NAMES.get(a.bookingSource) ?? a.bookingSource) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={empty}>Nothing booked in the next 30 days.</p>
      )}
      <h2 className="pt-2 text-base font-medium">Seen in the last 90 days, nothing booked</h2>
      {report.dueBack.length ? (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {["Patient", "Phone", "Last visit", "Treatment"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.dueBack.map((p) => (
              <tr key={p.patientId}>
                <td className={td}>
                  <Link href={`/patients/${p.patientId}`} className="underline-offset-2 hover:underline">
                    {p.patientName}
                  </Link>
                </td>
                <td className={td}>{p.phone ?? "—"}</td>
                <td className={`${td} whitespace-nowrap`}>{shortDate(clinicDateOf(p.lastVisit))}</td>
                <td className={td}>{p.lastService ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={empty}>Every recent patient already has a visit booked.</p>
      )}
    </>
  );
}

function Body({ report }: { report: DentistReport }): ReactNode {
  switch (report.kind) {
    case "day-sheet":
      return <DaySheet appointments={report.appointments} />;
    case "weekly-schedule":
      return <WeeklySchedule report={report} />;
    case "production":
      return <Production report={report} />;
    case "procedures":
      return <Procedures report={report} />;
    case "follow-up":
      return <FollowUp report={report} />;
  }
}

/** A printable report: a toolbar on screen, and only the sheet on paper. */
export function DentistReportSheet({ report, generatedOn }: { report: DentistReport; generatedOn: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/dashboard" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm hover:bg-[#F4F6FA]">
          <ChevronLeft className="size-4" aria-hidden />
          Back to dashboard
        </Link>
        <DownloadPdfButton fileName={pdfFileName(`${REPORT_TITLES[report.kind]} ${report.dentistName ?? "All dentists"}`, isoPeriod(report))} />
      </div>
      {/* The week prints across the page, as the design asks; the other sheets run down it. */}
      <article
        aria-label={REPORT_TITLES[report.kind]}
        data-orientation={report.kind === "weekly-schedule" ? undefined : "portrait"}
        className="report-print mx-auto flex w-full max-w-[1100px] flex-col gap-4 rounded-[22px] bg-white p-8 text-[#0E2A47] shadow-[0_8px_30px_rgba(14,42,71,0.08)] max-[720px]:p-4 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D5DCE5] pb-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs tracking-[0.08em] text-[#5E6B7E] uppercase">{report.clinicName}</span>
            <h1 className="text-2xl">{REPORT_TITLES[report.kind]}</h1>
            <span className="text-sm text-[#46566B]">
              {report.dentistName ?? "All dentists"} · {period(report)}
            </span>
          </div>
          <span className="text-xs text-[#5E6B7E]">Prepared {longDate(generatedOn)}</span>
        </header>
        <Body report={report} />
      </article>
    </div>
  );
}
