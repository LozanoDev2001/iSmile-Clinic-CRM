import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/shared/access-denied";
import { SearchBox } from "@/components/shared/search-box";
import { AddLeadDialog } from "@/features/leads/components/add-lead-dialog";
import { LeadPanel } from "@/features/leads/components/lead-panel";
import { ClosedView, PipelineView } from "@/features/leads/components/leads-views";
import { LEAD_TABS, leadsHref, parseLeadsState, recentMonths, type LeadsSearchParams } from "@/features/leads/leads-state";
import { DownloadPdfButton } from "@/features/reports/components/download-pdf-button";
import { ReportDocument } from "@/features/reports/components/report-document";
import { LeadsPdf } from "@/features/reports/pdf/leads-pdf";
import { fullMonth, reportFileName } from "@/features/reports/pdf/pdf-format";
import { LeadReport, LeadReportToolbar } from "@/features/leads/components/lead-report";
import { ReportMonthSelect } from "@/features/leads/components/report-month-select";
import { monthLong } from "@/features/reports/components/report-views";
import { clinicToday } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { ALL_MONTHS } from "@backend/features/leads/lead.schema";
import { getClosedLeads, getLead, getLeadBoard, getLeadCounts, getLeadOptions } from "@backend/features/leads/leads.service";
import { getLeadsReport, getReportClinicName } from "@backend/features/reports/reports.service";
import { can, pageCan } from "@backend/lib/authorization";
import { isAppError } from "@backend/lib/errors/app-error";

export const metadata: Metadata = { title: "Leads" };

const TABS = {
  pipeline: { label: "Pipeline", count: "open", badge: "bg-[#EEF1F5]" },
  won: { label: "Won", count: "won", badge: "bg-[#D7F2E5]" },
  lost: { label: "Terminated", count: "lost", badge: "bg-[#FBD9D4]" },
  report: { label: "Monthly Report", count: null, badge: "" },
} as const;

const tabClass = (on: boolean) =>
  cn("-mb-px inline-flex h-11 items-center gap-2 border-b-[2.5px] px-1 text-sm whitespace-nowrap transition-colors", on ? "border-report-blue font-semibold text-report-blue" : "border-transparent text-report-muted hover:border-report-border hover:text-report-navy");

export default async function LeadsPage({ searchParams }: { searchParams: Promise<LeadsSearchParams> }) {
  const { user, allowed } = await pageCan("leads.read");
  if (!allowed) return <AccessDenied />;
  const state = parseLeadsState(await searchParams);
  const canReport = can(user, "reports.read");
  const thisMonth = clinicToday().slice(0, 7);
  const reportMonth = state.month === ALL_MONTHS || state.month > thisMonth ? thisMonth : state.month;

  const showReport = state.tab === "report" && canReport;
  const [counts, options, board, closed, report, lead, clinicName] = await Promise.all([
    getLeadCounts(user),
    getLeadOptions(user),
    state.tab === "pipeline" ? getLeadBoard(user, { source: state.source, who: state.who, search: state.q }) : null,
    state.tab === "won" || state.tab === "lost" ? getClosedLeads(user, { status: state.tab, month: state.month }) : null,
    showReport ? getLeadsReport(user, { month: reportMonth }) : null,
    state.lead ? getLead(user, state.lead).catch((e) => (isAppError(e) && e.code === "NOT_FOUND" ? null : Promise.reject(e))) : null,
    showReport ? getReportClinicName(user) : "",
  ]);
  const closeHref = leadsHref(state, { lead: undefined, add: false });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-[1_1_320px] flex-col gap-1">
          <h1 className="text-[28px] font-semibold tracking-[-0.01em] text-report-navy sm:text-[30px]">Leads</h1>
          <p className="text-[13px] text-report-muted sm:text-sm">Track enquiries, conversions and team performance.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-[280px] max-w-full">
            <SearchBox id="lead-search" label="Search leads" placeholder="Search name, phone or treatment" icon={false} />
          </div>
          {can(user, "leads.create") ? (
            <Link href={leadsHref(state, { add: true, lead: undefined })} scroll={false} className="fill-orange inline-flex h-11 items-center rounded-[10px] px-[18px] text-[13px] font-semibold text-report-navy hover:brightness-105">
              + Add lead
            </Link>
          ) : null}
        </div>
      </div>

      <nav aria-label="Lead views" className="flex max-w-full gap-6 overflow-x-auto border-b border-report-border">
        {LEAD_TABS.filter((t) => t !== "report" || canReport).map((t) => {
          const on = state.tab === t;
          const count = TABS[t].count;
          return (
            <Link key={t} href={leadsHref(state, { tab: t, lead: undefined })} aria-current={on ? "page" : undefined} className={tabClass(on)}>
              {TABS[t].label}
              {count ? <span className={cn("inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium text-report-navy", TABS[t].badge)}>{counts[count]}</span> : null}
            </Link>
          );
        })}
      </nav>

      {board ? <PipelineView state={state} board={board} staff={options.staff} userId={user.id} /> : null}
      {closed ? <ClosedView state={state} closed={closed} reportHref={canReport ? leadsHref(state, { tab: "report", month: reportMonth, lead: undefined }) : undefined} /> : null}
      {report ? (
        <>
          <LeadReportToolbar month={report.month} previousMonth={report.previous.month} toDate={report.month === thisMonth}>
            <ReportMonthSelect
              value={leadsHref(state, { month: report.month, lead: undefined })}
              options={recentMonths(thisMonth)
                .reverse()
                .map((m) => ({ href: leadsHref(state, { month: m, lead: undefined }), label: `${monthLong(m)}${m === thisMonth ? " · To date" : ""}` }))}
            />
            <DownloadPdfButton fileName={reportFileName(clinicName, "Leads", fullMonth(report.month))} className="rounded-[10px] border-report-navy bg-report-navy text-white hover:bg-report-navy/90" />
          </LeadReportToolbar>
          <ReportDocument title="Monthly Leads Report" period={fullMonth(report.month)} pdf={<LeadsPdf report={report} toDate={report.month === thisMonth} clinicName={clinicName} generatedAt={new Date()} />}>
            <LeadReport report={report} />
          </ReportDocument>
        </>
      ) : null}
      {state.tab === "report" && !canReport ? <AccessDenied /> : null}

      {lead ? (
        <LeadPanel
          key={`${lead.id}-${lead.status}-${lead.stage}`}
          lead={lead}
          options={options}
          canUpdate={can(user, "leads.update")}
          canOpenPatients={can(user, "patients.read")}
          canBook={can(user, "appointments.create") && can(user, "patients.create")}
          canReadMedical={can(user, "patients.medical.read")}
          closeHref={closeHref}
        />
      ) : null}
      {state.add && can(user, "leads.create") ? <AddLeadDialog options={options} state={state} /> : null}
    </div>
  );
}
