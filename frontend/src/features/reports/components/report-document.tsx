import type { ReactNode } from "react";
import { ClinicLogo } from "@/components/shared/brand-logos";
import { cn } from "@/lib/utils";
import { formatStamp, periodText, type ReportPeriod } from "../report-pdf";

interface ReportDocumentProps {
  title: string;
  period: ReportPeriod;
  /** Applied filters and parameters, shown under the title in the PDF. */
  details?: string[];
  /** When the figures were read; defaults to when the page was rendered. */
  generatedAt?: Date;
  className?: string;
  /** A dedicated print layout; when given, it is printed instead of the on-screen content. */
  pdf?: ReactNode;
  children: ReactNode;
}

/** The printable report: the tab's own content plus a compact header that only appears in the PDF, or a dedicated print layout. */
export function ReportDocument({ title, period, details = [], generatedAt, className, pdf, children }: ReportDocumentProps) {
  const meta = [periodText(period), ...details].join(" · ");
  if (pdf) {
    return (
      <div className="report-print">
        <div className={cn("flex flex-col gap-4 print:hidden", className)}>{children}</div>
        {pdf}
      </div>
    );
  }
  return (
    <div className={cn("report-print flex flex-col gap-4", className)}>
      <header className="hidden items-center gap-3 border-b border-[#E3E7ED] pb-2 print:flex">
        <ClinicLogo className="w-[104px]! shrink-0" />
        <div className="flex min-w-0 grow flex-col">
          <h1 className="text-[17px] leading-tight font-semibold text-[#0E2A47]">{title}</h1>
          <p className="text-[11px] text-[#46566B]">{meta}</p>
        </div>
        <p className="shrink-0 text-right text-[10px] text-[#5E6B7E]">Data as of {formatStamp(generatedAt ?? new Date())}</p>
      </header>
      {children}
    </div>
  );
}
