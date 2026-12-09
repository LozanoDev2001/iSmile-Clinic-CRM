import Link from "next/link";
import { cn } from "@/lib/utils";
import { DENTITIONS, PERMANENT_LOWER, PERMANENT_UPPER, PRIMARY_LOWER, PRIMARY_UPPER, isUpper, quadrantName, toothName, type Dentition } from "@backend/features/dental-chart/teeth";
import type { DentalChartData, ToothState } from "@backend/features/dental-chart/dental-chart.types";
import { CONDITION_CODE, CONDITION_LABEL, DENTITION_LABEL, STATE_STYLE, describeMark, markCodes } from "../dental-format";
import { ToothShape } from "./tooth-shape";

export interface ChartLinks {
  tooth: (tooth: string) => string;
  view: (dentition: Dentition) => string;
}

const LEGEND_STATES: ToothState[] = ["healthy", "treated", "crown", "implant", "planned", "attention", "extracted"];
const LEGEND_CODES = (["caries", "fracture", "filling", "root_canal", "crown", "implant", "missing", "extracted"] as const).map((c) => `${CONDITION_CODE[c]} ${CONDITION_LABEL[c].toLowerCase()}`);

function Tooth({ tooth, chart, selected, href }: { tooth: string; chart: DentalChartData; selected: boolean; href: string }) {
  const summary = chart[tooth];
  const state = summary?.state ?? "healthy";
  const style = STATE_STYLE[state];
  const details = summary?.marks.map(describeMark) ?? [];
  const upper = isUpper(tooth);
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      aria-label={`Tooth ${tooth}, ${quadrantName(tooth).toLowerCase()} ${toothName(tooth).toLowerCase()}: ${style.label}${details.length ? `. ${details.join("; ")}` : ""}`}
      className={cn(
        // Upper teeth list bottom-up so every crown sits at the bite line and the numbers stay outside the arch.
        "group relative flex min-w-[30px] items-center gap-1 rounded-xl px-0.5 py-1 outline-none hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-[#1D5296]",
        upper ? "flex-col-reverse" : "flex-col",
        selected && "bg-[#EEF3FA] ring-2 ring-[#1D5296]",
      )}
    >
      <ToothShape tooth={tooth} state={state} className="transition-transform group-hover:-translate-y-0.5" />
      <span className={cn("text-[11px] tabular-nums", selected ? "font-semibold text-[#1D5296]" : "text-[#46566B]")}>{tooth}</span>
      <span className="h-3 text-[9px] leading-3 font-semibold whitespace-nowrap" style={{ color: style.text }} aria-hidden>
        {summary ? markCodes(summary.marks) : ""}
      </span>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-1/2 z-10 hidden w-max max-w-[220px] -translate-x-1/2 flex-col gap-0.5 rounded-xl bg-[#0E2A47] px-2.5 py-2 text-left text-[11px] leading-snug text-white shadow-lg group-hover:flex group-focus-visible:flex",
          upper ? "top-full mt-1" : "bottom-full mb-1",
        )}
      >
        <span className="font-semibold">
          Tooth {tooth} · {toothName(tooth)}
        </span>
        <span className="text-[#C9D6E8]">{style.label}</span>
        {details.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </span>
    </Link>
  );
}

function Row({ teeth, ...rest }: { teeth: string[]; chart: DentalChartData; selected?: string; links: ChartLinks }) {
  return (
    <div className={cn("flex justify-center gap-0.5", isUpper(teeth[0]) ? "items-end" : "items-start")}>
      {teeth.map((t) => (
        <Tooth key={t} tooth={t} chart={rest.chart} selected={rest.selected === t} href={rest.links.tooth(t)} />
      ))}
    </div>
  );
}

const ROWS: Record<Dentition, { upper: string[][]; lower: string[][] }> = {
  permanent: { upper: [PERMANENT_UPPER], lower: [PERMANENT_LOWER] },
  primary: { upper: [PRIMARY_UPPER], lower: [PRIMARY_LOWER] },
  // Primary teeth sit inside the permanent arch, nearest the bite line.
  mixed: {
    upper: [PERMANENT_UPPER, PRIMARY_UPPER],
    lower: [PRIMARY_LOWER, PERMANENT_LOWER],
  },
};

export function DentalChart({ chart, dentition, selected, links }: { chart: DentalChartData; dentition: Dentition; selected?: string; links: ChartLinks }) {
  const charted = Object.keys(chart).length;
  const rows = ROWS[dentition];
  return (
    <section aria-labelledby="chart-heading" className="glass-card flex min-w-0 flex-col gap-3.5 rounded-[24px] p-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="chart-heading" className="text-[15px] font-semibold">
            Dental chart
          </h2>
          <span className="text-xs text-[#5E6B7E]">
            {DENTITION_LABEL[dentition]} teeth · FDI numbering · {charted ? `${charted} ${charted === 1 ? "tooth" : "teeth"} charted` : "nothing charted yet"}
          </span>
        </div>
        <nav aria-label="Teeth shown" className="flex gap-1 rounded-full bg-[#EEF1F5] p-1">
          {DENTITIONS.map((d) => (
            <Link
              key={d}
              href={links.view(d)}
              scroll={false}
              aria-current={d === dentition ? "true" : undefined}
              className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs", d === dentition ? "bg-[#0E2A47] text-white" : "text-[#46566B] hover:text-[#0E2A47]")}
            >
              {DENTITION_LABEL[d]}
            </Link>
          ))}
        </nav>
      </div>

      {/* Teeth grow with the card (container queries); a phone-width card scrolls sideways instead. */}
      <div className="@container overflow-x-auto">
        <div className="mx-auto flex w-max flex-col gap-1.5 py-1 [--tooth-scale:0.8] @[640px]:[--tooth-scale:0.9] @[760px]:[--tooth-scale:1.1] @[860px]:[--tooth-scale:1.3] @[1000px]:[--tooth-scale:1.5]">
          {rows.upper.map((teeth) => (
            <Row key={teeth[0]} teeth={teeth} chart={chart} selected={selected} links={links} />
          ))}
          <div className="h-px bg-[#E3E7ED]" role="presentation" />
          {rows.lower.map((teeth) => (
            <Row key={teeth[0]} teeth={teeth} chart={chart} selected={selected} links={links} />
          ))}
        </div>
      </div>

      <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#46566B]">
        {LEGEND_STATES.map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <svg viewBox="0 0 14 14" className="size-3.5" aria-hidden>
              <rect x="1" y="1" width="12" height="12" rx="5" fill={STATE_STYLE[s].fill} stroke={STATE_STYLE[s].stroke} strokeWidth="2" strokeDasharray={STATE_STYLE[s].dashed ? "3 2" : undefined} />
            </svg>
            {STATE_STYLE[s].label}
          </li>
        ))}
      </ul>
      <p className="text-[11px] leading-[1.5] text-[#5E6B7E]">Codes under each tooth: {LEGEND_CODES.join(" · ")} · P· planned. Select a tooth to open its record.</p>
    </section>
  );
}
