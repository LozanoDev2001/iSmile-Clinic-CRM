import type { MonthLeads } from "@backend/features/dashboard/dashboard.types";
import { TrendChartPanel, longMonth } from "./trend-chart-panel";

const count = (n: number) => n.toLocaleString("en-PH");

/** New leads per month, with this month's won leads beside it. */
export function LeadsChartPanel({ trend }: { trend: MonthLeads[] }) {
  const current = trend[trend.length - 1];
  if (!current) return null;
  return (
    <TrendChartPanel
      title="New leads"
      points={trend.map((m) => ({ month: m.month, value: m.created }))}
      seriesLabel="new leads"
      format={count}
      axisFormat={count}
      emptyText="No leads came in these months yet."
      minStep={1}
      tile={{ href: "/leads", value: count(current.won), caption: `won in ${longMonth(current.month)} · open Leads` }}
    />
  );
}
