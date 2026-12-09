import type { MonthMoney } from "@backend/features/dashboard/dashboard.types";
import { compactPeso } from "../format";
import { TrendChartPanel, longMonth } from "./trend-chart-panel";

interface RevenueChartPanelProps {
  trend: MonthMoney[];
  collectedThisMonth: number;
}

/** Net revenue (billed less VAT) per month, with this month's collections beside it. */
export function RevenueChartPanel({ trend, collectedThisMonth }: RevenueChartPanelProps) {
  const current = trend[trend.length - 1];
  if (!current) return null;
  return (
    <TrendChartPanel
      title="Net revenue"
      points={trend.map((m) => ({ month: m.month, value: m.revenue }))}
      seriesLabel="net revenue"
      format={compactPeso}
      axisFormat={(v) => compactPeso(v).replace("₱", "")}
      emptyText="No invoices issued in these months yet."
      tile={{ href: "/billing", value: compactPeso(collectedThisMonth), caption: `collected in ${longMonth(current.month)} · open Collections & bank` }}
    />
  );
}
