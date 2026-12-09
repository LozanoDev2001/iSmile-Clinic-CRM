import { SOURCE_LABELS } from "@/features/appointments/calendar-state";
import type { BookingSource } from "@backend/features/appointments/appointments.types";
import type { OverviewReport } from "@backend/features/reports/reports.types";
import { compareMetric, formatMetric, type Comparable } from "./pdf-format";

export const channelLabel = (source: string) => SOURCE_LABELS[source as BookingSource] ?? source;

export interface Finding {
  title: string;
  detail?: string;
}

const LEVEL_TEXT = { low: "under-used", high: "very busy" } as const;

/** KPIs that moved against the comparison period, split by whether the move is good news. */
export function kpiMoves(kpis: (Comparable & { label: string; definition?: string })[]) {
  const improved: Finding[] = [];
  const declined: Finding[] = [];
  const steady: Finding[] = [];
  for (const k of kpis) {
    const change = compareMetric(k);
    if (!change || k.value === null || k.previous == null) continue;
    const from = formatMetric(k.format, k.previous);
    const to = formatMetric(k.format, k.value);
    if (change.direction === "flat") {
      steady.push({ title: `${k.label} held at ${to}.` });
      continue;
    }
    const finding = { title: `${k.label} ${change.direction === "up" ? "rose" : "fell"} from ${from} to ${to} (${change.text}).`, detail: k.definition };
    (change.tone === "good" ? improved : declined).push(finding);
  }
  return { improved, declined, steady };
}

/** Plain facts from the period's breakdowns: the leading source and channel, and flagged utilisation. */
export function keyObservations(r: OverviewReport): Finding[] {
  const facts: Finding[] = [];
  const source = [...r.sources].sort((a, b) => b.patients - a.patients)[0];
  if (source) facts.push({ title: `${source.label} brought the most new patients: ${formatMetric("count", source.patients)} (${formatMetric("percent", source.share)} of new patients).` });
  const channel = [...r.channels].sort((a, b) => b.appointments - a.appointments)[0];
  if (channel) facts.push({ title: `Leading booking channel: ${channelLabel(channel.source)}, with ${formatMetric("count", channel.appointments)} appointments (${formatMetric("percent", channel.share)}).` });
  for (const row of [...r.dentists, ...(r.chairs ?? [])]) {
    if (row.utilisation === null || (row.level !== "low" && row.level !== "high")) continue;
    facts.push({ title: `${row.name} was ${LEVEL_TEXT[row.level]}: ${formatMetric("percent", row.utilisation)} of opening hours booked.` });
  }
  return facts;
}
