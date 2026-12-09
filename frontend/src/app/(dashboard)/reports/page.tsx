import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/shared/access-denied";
import { clinicToday } from "@/config/clinic";
import { OverviewReportView } from "@/features/reports/components/overview-view";
import { DownloadPdfButton } from "@/features/reports/components/download-pdf-button";
import { ReportDocument } from "@/features/reports/components/report-document";
import { periodText } from "@/features/reports/report-pdf";
import { OverviewPdf } from "@/features/reports/pdf/overview-pdf";
import { reportFileName } from "@/features/reports/pdf/pdf-format";
import { PeriodToggle, ReportFilterBar } from "@/features/reports/components/report-filters";
import { AnalyticsView } from "@/features/reports/components/analytics-view";
import { ConsultantView } from "@/features/reports/components/consultant-view";
import { CooReportView } from "@/features/reports/components/coo-view";
import { SalesView } from "@/features/reports/components/sales-view";
import { ServicesView } from "@/features/reports/components/services-view";
import { RANGE_LABELS, appliedFilterLabels, filterParams, reportsHref, type ReportParams } from "@/features/reports/report-params";
import { ScrollNav } from "@/features/reports/components/scroll-nav";
import { cn } from "@/lib/utils";
import { getOverviewReport, getReportFilterOptions } from "@backend/features/reports/overview.service";
import { reportFiltersSchema } from "@backend/features/reports/reports.schema";
import { getPatientAnalytics } from "@backend/features/reports/analytics.service";
import { getConsultantReport } from "@backend/features/reports/consultant.service";
import { getCooReport } from "@backend/features/reports/coo.service";
import { getReportClinicName, getSalesReport } from "@backend/features/reports/reports.service";
import { getServicesReport } from "@backend/features/reports/services-report.service";
import { pageCan } from "@backend/lib/authorization";
import { BILLING_ENABLED } from "@backend/config/features";

export const metadata: Metadata = { title: "Reports" };

const ALL_TABS = [
  { id: "overview", label: "Overview" },
  { id: "analytics", label: "Analytics" },
  { id: "sales", label: "Monthly sales report" },
  { id: "services", label: "Services" },
  { id: "coo", label: "Monthly COO report" },
  { id: "consultant", label: "crwdForce consultant" },
  { id: "ideal", label: "Ideal patient profile" },
] as const;
type Tab = (typeof ALL_TABS)[number]["id"];
// The sales report lists invoices, so it is hidden while billing is off.
const TABS = ALL_TABS.filter((t) => BILLING_ENABLED || t.id !== "sales");

// Tabs still being built show what they will hold instead of placeholder figures.
const UPCOMING: Partial<Record<Tab, string>> = {
  ideal: "The patients iSmile wants to attract, checked against the real patient base. For marketing direction only.",
};

const OVERVIEW_TITLE = "Overview report";
// Tabs whose PDF carries the clinic name in its header.
const PDF_TABS: Tab[] = ["overview", "analytics", "services", "coo", "consultant"];
const updatedAt = new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, allowed } = await pageCan("reports.read");
  if (!allowed) return <AccessDenied />;
  const raw = await searchParams;
  const params: ReportParams = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  // The old Leads report link now opens Analytics.
  const requested = params.tab === "leads" ? "analytics" : params.tab;
  const tab: Tab = TABS.some((t) => t.id === requested) ? (requested as Tab) : "overview";
  const upcoming = UPCOMING[tab];
  const thisMonth = clinicToday().slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") && (params.month ?? "") <= thisMonth ? (params.month as string) : thisMonth;

  const filters = reportFiltersSchema.parse(params);
  const filterQuery = filterParams(params);
  const [overview, options] = tab === "overview" ? await Promise.all([getOverviewReport(user, params), getReportFilterOptions(user)]) : [null, null];
  const clinicName = PDF_TABS.includes(tab) ? await getReportClinicName(user) : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3.5 print:hidden">
        <div className="flex grow flex-col gap-0.5">
          <h1 className="text-[32px] leading-tight font-light tracking-[-0.01em] text-[#0E2A47]">Reports</h1>
          <p className="text-[13px] text-[#5E6B7E]">
            {overview ? (
              <>
                {RANGE_LABELS[filters.range]} · {periodText(overview.range)} · vs {periodText(overview.compare)} · updated {updatedAt.format(overview.generatedAt)}
              </>
            ) : (
              "How the clinic and Mia are performing"
            )}
          </p>
        </div>
        {overview ? (
          <div className="flex flex-wrap items-center gap-2">
            <PeriodToggle active={filters.range} params={filterQuery} />
            <DownloadPdfButton fileName={reportFileName(clinicName, "Overview", overview.range)} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <ScrollNav label="Report sections" className="gap-1 rounded-full bg-white p-1.5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={t.id === "overview" ? reportsHref(filterQuery) : `/reports?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={cn("inline-flex h-9 items-center rounded-full px-4 text-sm", tab === t.id ? "bg-[#1D5296] font-medium text-white" : "text-[#46566B] hover:bg-[#F4F6F9]")}
            >
              {t.label}
            </Link>
          ))}
        </ScrollNav>
        {overview && options ? <ReportFilterBar filters={filters} options={options} /> : null}
      </div>

      {overview && options ? (
        <ReportDocument
          title={OVERVIEW_TITLE}
          period={overview.range}
          details={[RANGE_LABELS[filters.range], `vs ${periodText(overview.compare)}`, ...appliedFilterLabels(filters, options)]}
          generatedAt={overview.generatedAt}
          pdf={<OverviewPdf report={overview} clinicName={clinicName} details={appliedFilterLabels(filters, options)} />}
        >
          {/* Keyed by the filters so every period or filter click replays the counting and chart animations. */}
          <OverviewReportView key={new URLSearchParams(filterQuery as Record<string, string>).toString()} report={overview} />
        </ReportDocument>
      ) : null}
      {tab === "sales" ? <SalesView key={month} report={await getSalesReport(user, { month })} thisMonth={thisMonth} /> : null}
      {tab === "services" ? <ServicesView key={month} report={await getServicesReport(user, { month })} thisMonth={thisMonth} clinicName={clinicName} /> : null}
      {/* Keyed by the query so every range or chart click replays the bar animations. */}
      {tab === "analytics" ? <AnalyticsView key={JSON.stringify(params)} report={await getPatientAnalytics(user, params)} clinicName={clinicName} /> : null}
      {tab === "coo" ? <CooReportView key={JSON.stringify(params)} report={await getCooReport(user, params)} clinicName={clinicName} /> : null}
      {tab === "consultant" ? <ConsultantView key={JSON.stringify(params)} report={await getConsultantReport(user, params)} clinicName={clinicName} /> : null}
      {upcoming ? (
        <section className="flex flex-col gap-2 rounded-[24px] bg-white p-6 shadow-[0_1px_2px_rgba(14,42,71,0.04)]">
          <span className="text-[11px] font-semibold tracking-[0.08em] text-[#A55A00] uppercase">Coming next</span>
          <h2 className="text-lg font-medium text-[#0E2A47]">{TABS.find((t) => t.id === tab)?.label}</h2>
          <p className="max-w-2xl text-sm text-[#46566B]">{upcoming}</p>
        </section>
      ) : null}
    </div>
  );
}
