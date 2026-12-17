import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AssessmentDetail } from "@backend/features/assessments/assessment.types";
import { DATE_WORDS, STATUS_META, asBool, asList, asText, isMissing, isWide, optionLabel, sectionProgress, sectionsFor, type Question, type Section } from "../assessment-format";
import { formatDate, formatDateTime, formatDay } from "../format";

const NOT_RECORDED = <span className="text-[#9AA6B6]">Not recorded yet</span>;
const pill = "inline-flex h-6 items-center rounded-full px-2.5 text-xs";

function Detail({ children }: { children: ReactNode }) {
  return <span className="block text-[13px] leading-[1.45] whitespace-pre-line text-[#46566B]">{children}</span>;
}

function Answer({ q, values }: { q: Question; values: Record<string, unknown> }) {
  const v = values[q.key];
  switch (q.kind) {
    case "yesno": {
      const b = asBool(v);
      if (b === null) return NOT_RECORDED;
      const choice = q.choice && asText(values[q.choice.key]);
      const detail = q.detail && asText(values[q.detail.key]);
      return (
        <span className="flex flex-col gap-1">
          <span className={cn(pill, "self-start", b ? "bg-[#E4EEFB] text-[#1D5296]" : "bg-[#EEF1F5] text-[#46566B]")}>
            {b ? "Yes" : "No"}
            {b && q.choice && choice ? ` · ${optionLabel(q.choice.options, choice)}` : ""}
          </span>
          {b && detail ? <Detail>{detail}</Detail> : null}
        </span>
      );
    }
    case "date": {
      const d = asText(v);
      if (!d) return NOT_RECORDED;
      return <span>{DATE_WORDS[d] ?? formatDate(d)}</span>;
    }
    case "multi": {
      const list = asList(v);
      if (!list?.length) return NOT_RECORDED;
      const other = q.other && asText(values[q.other.key]);
      return (
        <span className="flex flex-wrap gap-1.5">
          {list.map((id) => (
            <span key={id} className={cn(pill, id === "none" ? "bg-[#EEF1F5] text-[#46566B]" : "bg-[#E4EEFB] text-[#1D5296]")}>
              {id === "other" && other ? `Other: ${other}` : optionLabel(q.options, id)}
            </span>
          ))}
        </span>
      );
    }
    case "phone": {
      if (q.notApplicableKey && values[q.notApplicableKey] === true) return <span>No landline</span>;
      const phone = asText(v);
      if (!phone) return NOT_RECORDED;
      return (
        <a href={`tel:${phone}`} className="text-[#1D5296] underline-offset-2 hover:underline">
          {phone}
        </a>
      );
    }
    default: {
      const text = asText(v);
      return text ? <span className="whitespace-pre-line">{text}</span> : NOT_RECORDED;
    }
  }
}

function SectionCard({ section, values }: { section: Section; values: Record<string, unknown> }) {
  const { answered, total } = sectionProgress(section, values);
  const missing = total - answered;
  return (
    <details open className="group glass-card rounded-[24px] p-5 [&::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
        <h2 className="text-[15px] font-semibold">{section.title}</h2>
        {total ? (
          <span className={cn(pill, missing ? "bg-[#FDE3BD] text-[#5A3500]" : "bg-[#D7F2E5] text-[#0B3D26]")}>{missing ? `${missing} of ${total} not recorded` : "All recorded"}</span>
        ) : null}
        <ChevronDown className="ml-auto size-4 text-[#5E6B7E] transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-4 flex flex-col gap-5">
        {section.groups.map((g, i) => (
          <div key={g.title ?? i} className="flex flex-col gap-3">
            {g.title ? <h3 className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">{g.title}</h3> : null}
            {g.note ? <p className="text-xs text-[#5E6B7E]">{g.note}</p> : null}
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-x-5 gap-y-4">
              {g.questions.map((q) => (
                <div key={q.key} className={cn("flex min-w-0 flex-col gap-1.5", isWide(q) && "col-span-full")}>
                  <dt className="text-xs leading-[1.4] text-[#5E6B7E]">
                    {q.label}
                    {isMissing(q, values) ? (
                      <span className="ml-1.5 text-[11px] text-[#A55A00]">· required</span>
                    ) : null}
                  </dt>
                  <dd className="text-sm break-words text-[#0E2A47]">
                    <Answer q={q} values={values} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </details>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] tracking-[0.06em] text-[#5E6B7E] uppercase">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

export function AssessmentView({ detail: d, editHref }: { detail: AssessmentDetail; editHref?: string }) {
  const values: Record<string, unknown> = { ...d.values };
  const status = STATUS_META[d.status];
  const started = d.status !== "not_started";
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Assessment summary" className="glass-card flex flex-col gap-4 rounded-[24px] p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#E4EEFB] text-[#1D5296]">
            <ClipboardList className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-medium">Patient&apos;s Initial Assessment</h2>
              <span className={cn(pill, status.className)}>{status.label}</span>
            </span>
            <p className="text-[13px] text-[#5E6B7E]">Medical history, dental history and patient-reported information.</p>
          </div>
          {editHref ? (
            <Link href={editHref} scroll={false} className="btn-navy inline-flex h-11 items-center rounded-full px-[18px] text-[13px] font-medium text-white hover:brightness-110">
              {started ? "Edit assessment" : "Start assessment"}
            </Link>
          ) : null}
        </div>
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4 border-t border-[#E3E7ED] pt-4">
          <Meta label="Initial assessment" value={d.createdAt ? formatDay(d.createdAt) : "Not started"} />
          <Meta label="Completed" value={d.completedAt ? formatDay(d.completedAt) : "Not yet"} />
          <Meta label="Last updated" value={d.updatedAt ? formatDateTime(d.updatedAt) : "—"} />
          <Meta label="Last updated by" value={d.updatedBy ?? "—"} />
        </dl>
      </section>

      {sectionsFor(d.form).map((s) => (
        <SectionCard key={s.id} section={s} values={values} />
      ))}

      {d.history.length ? (
        <details className="group glass-card rounded-[24px] p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
            <h2 className="text-[15px] font-semibold">Change history</h2>
            <span className="text-xs text-[#5E6B7E]">
              {d.history.length} saved {d.history.length === 1 ? "version" : "versions"} · the original is kept
            </span>
            <ChevronDown className="ml-auto size-4 text-[#5E6B7E] transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ol className="mt-3 flex flex-col divide-y divide-[#EDF0F4]">
            {d.history.map((h) => (
              <li key={h.version} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px]">
                <span className="w-20 text-[#5E6B7E]">Version {h.version}</span>
                <span className={cn(pill, STATUS_META[h.status].className)}>{STATUS_META[h.status].label}</span>
                <span>{formatDateTime(h.savedAt)}</span>
                <span className="text-[#5E6B7E]">{h.savedBy ?? "Unknown"}</span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}
