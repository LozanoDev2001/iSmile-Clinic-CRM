import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/shared/access-denied";
import { clinicToday } from "@/config/clinic";
import { DentistReportSheet, REPORT_TITLES } from "@/features/dashboard/components/dentist-report-sheet";
import { BILLING_ENABLED } from "@backend/config/features";
import { seesDentistMoney } from "@backend/features/dashboard/dashboard.service";
import { getDentistReport } from "@backend/features/dashboard/dentist-reports.service";
import { DENTIST_REPORTS, type DentistReportKey } from "@backend/features/dashboard/dentist-reports.types";
import { can, pageCan } from "@backend/lib/authorization";

const MONEY_REPORTS: DentistReportKey[] = ["production", "procedures"];
const isReport = (value: string): value is DentistReportKey => (DENTIST_REPORTS as readonly string[]).includes(value);

export async function generateMetadata({ params }: { params: Promise<{ report: string }> }): Promise<Metadata> {
  const { report } = await params;
  return { title: isReport(report) ? REPORT_TITLES[report] : "Report" };
}

export default async function DentistReportPage({ params, searchParams }: { params: Promise<{ report: string }>; searchParams: Promise<{ date?: string; month?: string }> }) {
  const { report } = await params;
  if (!isReport(report) || (!BILLING_ENABLED && MONEY_REPORTS.includes(report))) notFound();
  const { user, allowed } = await pageCan("dashboards.dentist");
  if (!allowed || !can(user, "appointments.read")) return <AccessDenied />;
  if (MONEY_REPORTS.includes(report) && !seesDentistMoney(user)) return <AccessDenied description="This report shows revenue, which your role can't see." />;
  const data = await getDentistReport(user, { report, ...(await searchParams) });
  return <DentistReportSheet report={data} generatedOn={clinicToday()} />;
}
