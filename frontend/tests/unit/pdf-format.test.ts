import { describe, expect, it } from "vitest";
import { compareMetric, coverPeriodLabel, cssString, fullMonth, isPeriodToDate, periodLabel, reportFileName } from "@/features/reports/pdf/pdf-format";
import { keyObservations, kpiMoves } from "@/features/reports/pdf/overview-insights";
import type { OverviewReport } from "@backend/features/reports/reports.types";

describe("compareMetric", () => {
  it("says nothing when the value is missing or never compared", () => {
    expect(compareMetric({ value: null, previous: 4, format: "count" })).toBeNull();
    expect(compareMetric({ value: 4, format: "count" })).toBeNull();
  });

  it("names missing comparisons and unchanged figures", () => {
    expect(compareMetric({ value: 4, previous: null, format: "count" })?.text).toBe("No comparison data");
    expect(compareMetric({ value: 4, previous: 4, format: "count", better: "up" })).toEqual({ text: "No change", tone: "neutral", direction: "flat" });
  });

  it("never divides by a zero previous value", () => {
    expect(compareMetric({ value: 3, previous: 0, format: "peso", better: "up" })).toEqual({ text: "New activity", tone: "good", direction: "up" });
  });

  it("uses points for rates and judges the direction by which way is better", () => {
    expect(compareMetric({ value: 12.5, previous: 10, format: "percent", better: "down" })).toEqual({ text: "+2.5 pts", tone: "bad", direction: "up" });
  });

  it("shows small counts as absolute moves and large ones as percentages", () => {
    expect(compareMetric({ value: 5, previous: 2, format: "count", better: "up" })?.text).toBe("+3");
    expect(compareMetric({ value: 45, previous: 40, format: "count", better: "up" })?.text).toBe("+12.5%");
    expect(compareMetric({ value: 3, previous: 5, format: "minutes", better: "down" })).toEqual({ text: "−2 min", tone: "good", direction: "down" });
  });
});

describe("periodLabel and reportFileName", () => {
  it("names whole months, quarters and years", () => {
    expect(periodLabel({ from: "2026-12-01", to: "2026-12-31" })).toBe("December 2026");
    expect(periodLabel({ from: "2026-10-01", to: "2026-12-31" })).toBe("Q4 2026");
    expect(periodLabel({ from: "2026-01-01", to: "2026-12-31" })).toBe("2026");
    expect(periodLabel(fullMonth("2026-02"))).toBe("February 2026");
  });

  it("names other ranges by their dates", () => {
    expect(periodLabel({ from: "2026-12-01", to: "2026-12-09" })).toBe("Dec 1 – Dec 9, 2026");
    expect(periodLabel({ from: "2026-02-01", to: "2026-04-30" })).toBe("Feb 1 – Apr 30, 2026");
  });

  it("builds file names from the clinic, section and period", () => {
    expect(reportFileName("iSmile", "Overview", { from: "2026-12-01", to: "2026-12-31" })).toBe("iSmile_Overview_December_2026");
    expect(reportFileName("iSmile", "Monthly COO Report", fullMonth("2026-12"))).toBe("iSmile_Monthly_COO_Report_December_2026");
    expect(reportFileName("iSmile", "Overview", { from: "2026-10-01", to: "2026-12-31" })).toBe("iSmile_Quarterly_Performance_Q4_2026");
    expect(reportFileName("iSmile", "Overview", { from: "2026-01-01", to: "2026-12-31" })).toBe("iSmile_Annual_Performance_2026");
    expect(reportFileName("iSmile Downtown", "crwdForce Consultant", { from: "2026-11-10", to: "2026-12-09" })).toBe("iSmile_Downtown_crwdForce_Consultant_2026-11-10_to_2026-12-09");
    expect(reportFileName("", "Services", fullMonth("2026-11"))).toBe("iSmile_Services_November_2026");
  });

  it("calls a whole year an annual report on the cover", () => {
    expect(coverPeriodLabel({ from: "2026-01-01", to: "2026-12-31" })).toBe("Annual Report 2026");
    expect(coverPeriodLabel(fullMonth("2026-12"))).toBe("December 2026");
  });
});

describe("isPeriodToDate", () => {
  it("is true until the period's last day has passed", () => {
    expect(isPeriodToDate({ from: "2026-12-01", to: "2026-12-31" }, "2026-12-09")).toBe(true);
    expect(isPeriodToDate({ from: "2026-11-01", to: "2026-11-30" }, "2026-12-09")).toBe(false);
  });
});

describe("cssString", () => {
  it("escapes quotes, backslashes and markup", () => {
    expect(cssString(`Dr "A" \\ </style>`)).toBe(`"Dr \\"A\\" \\\\ \\3c /style>"`);
  });
});

const report = {
  kpis: [
    { key: "new_patients", label: "New patients", value: 12, previous: 8, format: "count", better: "up", definition: "d" },
    { key: "no_show_rate", label: "No-show rate", value: 10, previous: 5, format: "percent", better: "down", definition: "d" },
    { key: "appointments", label: "Total appointments", value: 30, previous: 30, format: "count", better: "up", definition: "d" },
    { key: "completion_rate", label: "Completion rate", value: null, previous: 50, format: "percent", better: "up", definition: "d" },
  ],
  sources: [
    { label: "Instagram", patients: 2, share: 20, revenue: 0, conversion: null },
    { label: "Facebook", patients: 8, share: 80, revenue: 0, conversion: 50 },
  ],
  channels: [{ source: "front_desk", appointments: 30, share: 100, completed: 20 }],
  dentists: [{ id: "1", name: "Dr Cruz", detail: null, availableHours: 100, bookedHours: 30, occupiedHours: 20, utilisation: 30, level: "low" }],
  chairs: null,
} as unknown as OverviewReport;

describe("overview insights", () => {
  it("splits KPI moves by whether they are good news and skips unmeasured ones", () => {
    const moves = kpiMoves(report.kpis);
    expect(moves.improved.map((f) => f.title)).toEqual(["New patients rose from 8 to 12 (+4)."]);
    expect(moves.declined.map((f) => f.title)).toEqual(["No-show rate rose from 5% to 10% (+5 pts)."]);
    expect(moves.steady.map((f) => f.title)).toEqual(["Total appointments held at 30."]);
  });

  it("states the leading source and channel and flagged utilisation", () => {
    expect(keyObservations(report).map((f) => f.title)).toEqual([
      "Facebook brought the most new patients: 8 (80% of new patients).",
      "Leading booking channel: Front desk, with 30 appointments (100%).",
      "Dr Cruz was under-used: 30% of opening hours booked.",
    ]);
  });
});
