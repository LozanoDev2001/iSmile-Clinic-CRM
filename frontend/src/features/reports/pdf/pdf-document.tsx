import type { ReactNode } from "react";
import { ClinicLogo } from "@/components/shared/brand-logos";
import { clinicToday } from "@/config/clinic";
import { formatDay, formatStamp, periodText, type ReportPeriod } from "../report-pdf";
import { coverPeriodLabel, cssString, isPeriodToDate, periodLabel } from "./pdf-format";

export interface PdfReportMeta {
  /** The report's full name, e.g. "Clinic Performance Report"; shown on the cover and in the running header. */
  title: string;
  clinicName: string;
  period: ReportPeriod;
  compare?: ReportPeriod;
  /** Applied filters and parameters, e.g. "Dentist: Dr Cruz". */
  details?: string[];
  generatedAt: Date;
  preparedFor?: string;
}

/** The approved cover geometry, drawn on a 297 × 420 grid that scales to the A4 sheet. */
const COVER_VIEWBOX = "0 0 297 420";
const COVER_CURVE = "M297 0 H219 C219 148 153 186 153 303 C153 350 180 391 212 420 H297 Z";
const COVER_LINE = "M297 0 H264 C264 173 193 219 193 313 C193 360 216 400 241 420";

/** The print-only report: the Healthcare Signature cover, then sections under the running header and footer the print stylesheet adds. */
export function PdfDocument({ meta, children }: { meta: PdfReportMeta; children: ReactNode }) {
  const today = clinicToday();
  const dataThrough = isPeriodToDate(meta.period, today) && today >= meta.period.from ? today : null;
  const running = `${meta.title} · ${periodLabel(meta.period)}${dataThrough ? " (to date)" : ""}`;
  const clinic = meta.clinicName || "Clinic report";
  return (
    <div className="pdf-doc hidden print:block">
      <style dangerouslySetInnerHTML={{ __html: `:root{--pdf-clinic:${cssString(clinic)};--pdf-report:${cssString(running)}}` }} />
      <PdfCover meta={meta} dataThrough={dataThrough} />
      {children}
    </div>
  );
}

function PdfCover({ meta, dataThrough }: { meta: PdfReportMeta; dataThrough: string | null }) {
  const facts: [string, string][] = [
    ["Reporting period", periodText(meta.period)],
    ...(meta.compare ? ([["Comparison period", periodText(meta.compare)]] as [string, string][]) : []),
    ...(dataThrough ? ([["Data through", `${formatDay(dataThrough)} (period to date)`]] as [string, string][]) : []),
    ...(meta.details?.length ? ([["Filters", meta.details.join(" · ")]] as [string, string][]) : []),
  ];
  return (
    <section className="pdf-cover relative overflow-hidden text-white" aria-label={`${meta.title} cover`}>
      <svg className="absolute inset-0 size-full" viewBox={COVER_VIEWBOX} preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="pdf-cover-curve" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" style={{ stopColor: "var(--pdf-cover-highlight)" }} />
            <stop offset="1" style={{ stopColor: "var(--pdf-cover-secondary)" }} />
          </linearGradient>
        </defs>
        <rect width="297" height="420" style={{ fill: "var(--pdf-cover-bg)" }} />
        <path d={COVER_CURVE} fill="url(#pdf-cover-curve)" />
        <path d={COVER_LINE} fill="none" strokeWidth="0.5" style={{ stroke: "var(--pdf-cover-line)" }} strokeOpacity="0.4" />
        <circle cx="262" cy="386" r="30" fill="none" strokeWidth="0.5" style={{ stroke: "var(--pdf-cover-line)" }} strokeOpacity="0.18" />
      </svg>

      <div className="absolute top-[21mm] left-[19mm] rounded-[4pt] bg-white px-[3mm] py-[2mm]">
        <ClinicLogo className="h-auto w-[40mm]!" />
      </div>

      <div className="absolute top-[86mm] right-[20mm] left-[20mm] flex flex-col">
        <span className="pl-[8mm] text-[10pt] font-medium tracking-[0.18em] text-(--pdf-cover-eyebrow) uppercase">Executive report</span>
        <h1 className="mt-[5mm] max-w-[100mm] border-l-[2.5pt] border-(--pdf-orange) pl-[7mm] text-[40pt] leading-[1.08] font-bold tracking-[-0.01em]">{meta.title}</h1>
        <p className="mt-[7mm] pl-[8mm] text-[20pt] font-medium">{coverPeriodLabel(meta.period)}</p>
        <div className="mt-[14mm] h-0 border-t-[0.6pt] border-white/25" aria-hidden />
        <dl className="mt-[9mm] grid max-w-[132mm] grid-cols-2 gap-x-[10mm] gap-y-[6mm]">
          {facts.map(([term, value]) => (
            <div key={term} className={term === "Filters" ? "col-span-2" : undefined}>
              <dt className="text-[8.5pt] font-medium tracking-[0.14em] text-(--pdf-cover-meta) uppercase">{term}</dt>
              <dd className="mt-[1.5mm] text-[11pt] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-[9mm] text-[9.5pt] leading-[1.6] text-(--pdf-cover-text)">
          Prepared for {meta.preparedFor ? `${meta.preparedFor}, clinic management` : "clinic management"}
          <br />
          Generated: {formatStamp(meta.generatedAt)}
        </p>
      </div>

      <span className="absolute bottom-[19mm] left-[20mm] text-[7.5pt] font-medium tracking-[0.16em] text-(--pdf-cover-text) uppercase">Confidential business report</span>
    </section>
  );
}
