import { peso } from "@/features/billing/format";
import { clinicToday } from "@/config/clinic";
import type { KpiKey, OverviewKpi, OverviewReport, RevenuePoint, UtilisationRow } from "@backend/features/reports/reports.types";
import { HIGH_UTILISATION, LOW_UTILISATION } from "@backend/features/reports/overview.service";
import { BILLING_ENABLED } from "@backend/config/features";
import { formatStamp, periodText } from "../report-pdf";
import { PdfDocument } from "./pdf-document";
import { formatMetric, isPeriodToDate, periodLabel } from "./pdf-format";
import { PdfAbout, PdfBarChart, PdfBlock, PdfColumnChart, PdfColumns, PdfEmpty, PdfFindings, PdfInsight, PdfKpiGrid, PdfNote, PdfSection, PdfShareBar, PdfTable, type PdfKpi } from "./pdf-kit";
import { channelLabel, keyObservations, kpiMoves } from "./overview-insights";

const FINANCIAL: KpiKey[] = ["revenue", "collections", "receivables"];
const APPOINTMENT_KPIS: KpiKey[] = ["appointments", "completion_rate", "no_show_rate"];
const LEVEL_LABELS: Record<NonNullable<UtilisationRow["level"]>, string> = { low: "Under-used", normal: "Within range", high: "Very busy" };

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const bucketLabel = (p: RevenuePoint, unit: OverviewReport["chartUnit"]) => (unit === "month" ? MONTH.format(asDate(p.key)) : `${DAY_MONTH.format(asDate(p.from))}–${DAY_MONTH.format(asDate(p.to))}`);
const hours = (n: number) => formatMetric("hours", n);

export function OverviewPdf({ report: r, clinicName, details }: { report: OverviewReport; clinicName: string; details: string[] }) {
  const compareLabel = periodLabel(r.compare);
  const card = (k: OverviewKpi): PdfKpi => ({ ...k, compareLabel });
  const kpisOf = (keys: KpiKey[]) => r.kpis.filter((k) => keys.includes(k.key)).map(card);
  const toDate = isPeriodToDate(r.range, clinicToday());
  const intro = `${periodText(r.range)} compared with ${periodText(r.compare)}.${toDate ? " The period has not ended yet, so figures are period-to-date." : ""}`;
  return (
    <PdfDocument meta={{ title: "Clinic Performance Report", clinicName, period: r.range, compare: r.compare, details, generatedAt: r.generatedAt }}>
      <ExecutiveSummary r={r} intro={intro} operational={r.kpis.filter((k) => !FINANCIAL.includes(k.key)).map(card)} financial={kpisOf(FINANCIAL)} />
      <Acquisition r={r} card={kpisOf(["new_patients", "returning_patients"])} />
      <Appointments r={r} cards={kpisOf(APPOINTMENT_KPIS)} />
      <Mia mia={r.mia} />
      <Utilisation dentists={r.dentists} chairs={r.chairs} />
      {BILLING_ENABLED ? (
        <Revenue r={r} />
      ) : null}
      <PdfAbout
        rows={[
          ["Reporting period", `${periodText(r.range)}${toDate ? " (period to date)" : ""}`],
          ["Comparison period", periodText(r.compare)],
          ["Filters", details.length ? details.join(" · ") : "None"],
          ["Data sources", `iSmile CRM: patients, appointments, leads${BILLING_ENABLED ? ", invoices" : ""} and Mia conversations`],
          ["Generated", formatStamp(r.generatedAt)],
        ]}
        notes={r.kpis.map((k) => `${k.label}: ${k.definition}`)}
      />
    </PdfDocument>
  );
}

function ExecutiveSummary({ r, intro, operational, financial }: { r: OverviewReport; intro: string; operational: PdfKpi[]; financial: PdfKpi[] }) {
  const moves = kpiMoves(r.kpis);
  const facts = [...keyObservations(r), ...moves.steady];
  return (
    <PdfSection eyebrow="Section 01" title="Executive summary" intro={intro}>
      <PdfKpiGrid items={operational} />
      {financial.length ? (
        <PdfBlock title="Financial summary">
          <PdfKpiGrid items={financial} />
        </PdfBlock>
      ) : null}
      <PdfColumns>
        <PdfBlock title="Improved" note="Moved the better way against the comparison period" keep={false}>
          <PdfFindings items={moves.improved} tone="good" empty="No figure improved on the comparison period." />
        </PdfBlock>
        <PdfBlock title="Declined" note="Moved the worse way against the comparison period" keep={false}>
          <PdfFindings items={moves.declined} tone="bad" empty="No figure declined against the comparison period." />
        </PdfBlock>
      </PdfColumns>
      <PdfBlock title="Key observations" keep={false}>
        <PdfFindings items={facts} empty="There was not enough activity in this period to draw observations." />
      </PdfBlock>
    </PdfSection>
  );
}

function Acquisition({ r, card }: { r: OverviewReport; card: PdfKpi[] }) {
  const rows = [...r.sources].sort((a, b) => b.patients - a.patients);
  const head = ["Source", "New patients", "Share", "Lead win rate", ...(BILLING_ENABLED ? ["Revenue"] : [])];
  return (
    <PdfSection eyebrow="Section 02" title="Patient acquisition" intro="Where this period's new patients came from, by the lead each one came in on.">
      <PdfKpiGrid items={card} columns={2} />
      {rows.length ? (
        <>
          <PdfBlock title="New patients by source">
            <PdfBarChart bars={rows.map((s) => ({ label: s.label, value: s.patients, display: `${formatMetric("count", s.patients)} · ${formatMetric("percent", s.share)}` }))} />
          </PdfBlock>
          <PdfBlock title="Source breakdown" keep={false}>
            <PdfTable
              head={head}
              rows={rows.map((s) => [s.label, formatMetric("count", s.patients), formatMetric("percent", s.share), s.conversion === null ? "—" : formatMetric("percent", s.conversion), ...(BILLING_ENABLED ? [peso(s.revenue)] : [])])}
              empty=""
            />
            <PdfNote>Lead win rate is leads won ÷ leads received from that source in the period; — means no leads came in from it. Sources are not broken down for the comparison period.</PdfNote>
          </PdfBlock>
        </>
      ) : (
        <PdfEmpty>No new patients were recorded during the selected reporting period.</PdfEmpty>
      )}
    </PdfSection>
  );
}

function Appointments({ r, cards }: { r: OverviewReport; cards: PdfKpi[] }) {
  const rows = [...r.channels].sort((a, b) => b.appointments - a.appointments);
  return (
    <PdfSection eyebrow="Section 03" title="Appointment performance" intro="Appointment volume and outcomes, and who booked the appointments.">
      <PdfKpiGrid items={cards} />
      {rows.length ? (
        <PdfBlock title="Who booked the appointments" note="Appointments in the period by booking channel, cancelled ones left out" keep={false}>
          <PdfShareBar parts={rows.map((c) => ({ label: channelLabel(c.source), share: c.share, display: formatMetric("percent", c.share) }))} />
          <PdfTable
            head={["Booking channel", "Scheduled", "Share", "Completed"]}
            rows={rows.map((c) => [channelLabel(c.source), formatMetric("count", c.appointments), formatMetric("percent", c.share), formatMetric("count", c.completed)])}
            empty=""
          />
          <PdfNote>Scheduled counts every appointment in the period that was not cancelled; completed counts those marked done. Mia chat and call bookings are not tagged separately yet, so they count under the channel staff recorded.</PdfNote>
        </PdfBlock>
      ) : (
        <PdfEmpty>No appointment activity was recorded during the selected reporting period.</PdfEmpty>
      )}
    </PdfSection>
  );
}

function Mia({ mia }: { mia: OverviewReport["mia"] }) {
  const items: PdfKpi[] = mia.metrics.map((m) => ({ label: m.label, value: m.value, format: m.format, estimate: m.kind === "estimate" }));
  return (
    <PdfSection eyebrow="Section 04" title="Mia performance & automation" intro="Mia's contribution to patient messaging in the period, measured from conversation records.">
      <PdfInsight>{mia.connected ? "Mia is connected." : "Mia is currently disconnected. The figures below cover activity recorded while she was connected."}</PdfInsight>
      <PdfKpiGrid items={items} />
      <PdfNote>Drafted replies are suggestions for staff; only replies staff chose to send reached patients. {mia.assumption}</PdfNote>
      {mia.unavailable.length ? (
        <PdfBlock title="Not tracked yet">
          <PdfFindings items={mia.unavailable.map((u) => ({ title: u }))} empty="" />
        </PdfBlock>
      ) : null}
    </PdfSection>
  );
}

function UtilisationTable({ rows, kind }: { rows: UtilisationRow[]; kind: string }) {
  return (
    <PdfTable
      head={[kind, "Open hrs", "Booked hrs", "Completed hrs", "Utilisation", "Status"]}
      rows={rows.map((u) => [u.detail ? `${u.name} · ${u.detail}` : u.name, hours(u.availableHours), hours(u.bookedHours), hours(u.occupiedHours), u.utilisation === null ? "—" : formatMetric("percent", u.utilisation), u.level ? LEVEL_LABELS[u.level] : "No opening hours"])}
      empty=""
    />
  );
}

const utilBars = (rows: UtilisationRow[]) => rows.map((u) => ({ label: u.name, value: u.utilisation ?? 0, display: u.utilisation === null ? "—" : formatMetric("percent", u.utilisation) }));

function Utilisation({ dentists, chairs }: { dentists: UtilisationRow[]; chairs: UtilisationRow[] | null }) {
  return (
    <PdfSection eyebrow="Section 05" title="Dentist & chair utilisation" intro="Booked hours as a share of the clinic's opening hours in the period.">
      {dentists.length ? (
        <>
          <PdfBlock title="Dentists">
            <PdfBarChart bars={utilBars(dentists)} format="percent" max={100} />
          </PdfBlock>
          <PdfBlock keep={false}>
            <UtilisationTable rows={dentists} kind="Dentist" />
          </PdfBlock>
        </>
      ) : (
        <PdfEmpty>No active dentists in this period.</PdfEmpty>
      )}
      {chairs ? (
        <>
          <PdfBlock title="Chairs">
            <PdfBarChart bars={utilBars(chairs)} format="percent" max={100} />
          </PdfBlock>
          <PdfBlock keep={false}>
            <UtilisationTable rows={chairs} kind="Chair" />
          </PdfBlock>
        </>
      ) : (
        <PdfEmpty>No chairs are set up yet, so chair utilisation can&apos;t be measured.</PdfEmpty>
      )}
      <PdfNote>
        Utilisation is booked hours ÷ opening hours. Under {LOW_UTILISATION}% is flagged under-used and over {HIGH_UTILISATION}% very busy. — means there were no opening hours to measure against.
      </PdfNote>
    </PdfSection>
  );
}

function Revenue({ r }: { r: OverviewReport }) {
  const total = (pick: (p: RevenuePoint) => number) => peso(r.revenue.reduce((s, p) => s + pick(p), 0));
  const hasRevenue = r.revenue.some((p) => p.billed || p.collected);
  return (
    <PdfSection eyebrow="Section 06" title="Revenue" intro={`Amount billed on invoices issued in each ${r.chartUnit}, VAT included.`}>
      {hasRevenue ? (
        <>
          <PdfBlock title={`Billed per ${r.chartUnit}`}>
            <PdfColumnChart points={r.revenue.map((p) => ({ label: bucketLabel(p, r.chartUnit), value: p.billed }))} format="peso" label="Amount billed per period" />
          </PdfBlock>
          <PdfBlock keep={false}>
            <PdfTable
              head={["Period", "Billed", "Collected", "Outstanding", "Comparison billed"]}
              rows={r.revenue.map((p) => [bucketLabel(p, r.chartUnit), peso(p.billed), peso(p.collected), peso(p.outstanding), peso(p.previousBilled)])}
              total={["Total", total((p) => p.billed), total((p) => p.collected), total((p) => p.outstanding), total((p) => p.previousBilled)]}
              empty=""
            />
          </PdfBlock>
        </>
      ) : (
        <PdfEmpty>No invoices were issued during the selected reporting period.</PdfEmpty>
      )}
    </PdfSection>
  );
}
