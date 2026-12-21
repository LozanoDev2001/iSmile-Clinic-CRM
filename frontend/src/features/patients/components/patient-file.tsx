import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarPlus, Pencil } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { InfoCard, StatTile } from "@/components/shared/info-card";
import { Pill } from "@/components/shared/pill";
import { clinicDateOf } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { BILLING_ENABLED } from "@backend/config/features";
import type { PatientBilling } from "@backend/features/billing/billing.types";
import type { PatientFile as PatientFileData } from "@backend/features/patients/patients.types";
import { peso } from "@/features/billing/format";
import { CHANNEL_LABELS, CIVIL_STATUS_LABELS, KID_MAX_AGE, SEX_LABELS, ageFrom, daysToBirthday, formatDate, formatDateTime, formatDay, labelOf } from "../format";
import type { Dentition } from "@backend/features/dental-chart/teeth";
import { DentalChart, type ChartLinks } from "./dental-chart";
import { AssessmentView } from "./assessment-view";
import { conditionsSummary } from "../assessment-format";
import type { AssessmentDetail } from "@backend/features/assessments/assessment.types";

const BIRTHDAY_SOON_DAYS = 30;
const RECENT_VISITS = 3;

export type PatientTab = "profile" | "assessment" | "history" | "chart";

function Field({ label, value, alert, wide }: { label: string; value: ReactNode; alert?: boolean; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "col-span-full xl:col-span-2")}>
      <dt className="text-[11px] tracking-[0.06em] text-[#5E6B7E] uppercase">{label}</dt>
      <dd className={cn("text-sm break-words", !value ? "text-[#9AA6B6]" : alert ? "text-[#B42318]" : "text-[#0E2A47]")}>{value || "Not recorded yet"}</dd>
    </div>
  );
}

interface PatientFileProps {
  patient: PatientFileData;
  tab: PatientTab;
  tabHref: (tab: PatientTab) => string;
  canEdit: boolean;
  canBook: boolean;
  /** Null when the user can't see billing. */
  billing: PatientBilling | null;
  dentition: Dentition;
  selectedTooth?: string;
  chartLinks: ChartLinks;
  editHref: string;
  /** Loaded only on the assessment tab, for staff with medical access. */
  assessment?: AssessmentDetail | null;
  /** Set when the user may edit the assessment. */
  assessmentEditHref?: string;
  /** The Dental care team card, shown on the profile tab. */
  careTeam?: ReactNode;
}

export function PatientFile({ patient: p, tab, tabHref, canEdit, canBook, billing, dentition, selectedTooth, chartLinks, editHref, assessment, assessmentEditHref, careTeam }: PatientFileProps) {
  const age = ageFrom(p.dob);
  const child = age !== null && age <= KID_MAX_AGE;
  const birthdayIn = daysToBirthday(p.dob);
  const alerts = [p.clinical?.allergies, p.clinical?.medicalConditions].filter(Boolean) as string[];
  const lastVisit = p.visits?.[0];
  const next = p.upcoming[0];
  const tabs: { id: PatientTab; label: string; short: string }[] = [
    { id: "profile", label: "Patient profile", short: "Profile" },
    ...(p.clinical ? [{ id: "assessment" as const, label: "Patient's Initial Assessment", short: "Assessment" }] : []),
    ...(p.chart ? [{ id: "chart" as const, label: "Dental chart", short: "Chart" }] : []),
    ...(p.visits ? [{ id: "history" as const, label: "Procedure history", short: "Procedures" }] : []),
  ];
  const reported = p.clinical?.reported;
  // Assessment answers win over the older free-text field; an explicit None shows as "None reported".
  const conditions = reported?.conditions?.length ? conditionsSummary(reported.conditions, reported.conditionsOther) : (p.clinical?.medicalConditions ?? undefined);
  const allergies = p.clinical?.allergies ?? (reported?.hasAllergies === false ? "None reported" : null);
  const medicines = p.clinical?.medications ?? (reported?.takingMedication === false ? "None reported" : null);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section aria-label="Patient summary" className="glass-card flex flex-wrap items-center gap-4 rounded-[24px] p-5 max-md:flex-col max-md:text-center">
        <Avatar name={p.fullName} letters={2} className="size-16 bg-[#0E2A47]! text-[22px] text-white" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 max-md:w-full max-md:items-center">
          <div className="flex flex-wrap items-baseline gap-x-3 max-md:flex-col max-md:items-center max-md:gap-0.5">
            <h2 className="text-2xl font-medium [overflow-wrap:anywhere] max-md:text-[22px]">{p.fullName}</h2>
            <span className="text-sm text-[#5E6B7E]">{p.patientNo}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 max-md:justify-center">
            {age !== null || p.sex ? <Pill tone="muted">{[age !== null ? `${age} yrs` : null, labelOf(SEX_LABELS, p.sex)].filter(Boolean).join(" · ")}</Pill> : null}
            <Pill tone="muted">Patient since {formatDay(p.createdAt)}</Pill>
            {BILLING_ENABLED ? <Pill tone={p.payer ? "purple" : "muted"}>{p.payer ? p.payer.name : "Self-pay"}</Pill> : null}
            {BILLING_ENABLED && p.scPwdId ? <Pill tone="green">Senior / PWD</Pill> : null}
            {alerts.length ? <Pill tone="red">Alert: {alerts[0]}</Pill> : null}
            {birthdayIn !== null && birthdayIn <= BIRTHDAY_SOON_DAYS ? (
              <Pill tone="amber">{birthdayIn === 0 ? "Birthday today" : `Birthday in ${birthdayIn} day${birthdayIn === 1 ? "" : "s"}`}</Pill>
            ) : null}
          </div>
        </div>
        {/* Phones get a full-width button row (stacked when very narrow); from md the buttons sit in the header as before. */}
        {canBook || canEdit ? (
          <div className="grid w-full auto-cols-fr grid-flow-col gap-2 max-[359px]:grid-flow-row md:contents [&>a]:max-md:justify-center">
            {canBook ? (
              <Link href={`/calendar?form=new&patient=${p.id}`} className="btn-navy inline-flex h-11 items-center gap-2 rounded-full px-[18px] text-[13px] font-medium text-white hover:brightness-110">
                <CalendarPlus className="size-4" aria-hidden />
                Book visit
              </Link>
            ) : null}
            {canEdit ? (
              <Link href={editHref} scroll={false} className="inline-flex h-11 items-center gap-2 rounded-full border border-[#D5DCE5] bg-white px-[18px] text-[13px] font-medium hover:bg-[#F4F6F9]">
                <Pencil className="size-4" aria-hidden />
                Edit details
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>

      <nav aria-label="Patient sections" className="flex gap-1 border-b border-[#E3E7ED]">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={tabHref(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn("-mb-px border-b-[3px] px-4 py-3 text-sm font-medium max-md:min-w-0 max-md:flex-1 max-md:px-1 max-md:text-center max-[400px]:px-0.5 max-[400px]:text-xs", tab === t.id ? "border-[#F39A1E] text-[#0E2A47]" : "border-transparent text-[#5E6B7E]")}
          >
            <span className="md:hidden">{t.short}</span>
            <span className="max-md:hidden">{t.label}</span>
          </Link>
        ))}
      </nav>

      {tab === "history" && p.visits ? (
        <InfoCard title="History of procedures" aside={<span className="text-xs text-[#5E6B7E]">Newest first</span>}>
          {p.visits.length ? (
            <ul className="flex flex-col divide-y divide-[#EDF0F4]">
              {p.visits.map((v) => (
                <li key={v.id} className="grid gap-1 py-3 sm:grid-cols-[140px_minmax(0,1fr)_160px]">
                  <span className="text-sm text-[#5E6B7E]">{formatDay(v.occurredAt)}</span>
                  <span className="flex min-w-0 flex-col gap-1">
                    {v.procedures.length ? <span className="text-[15px]">{v.procedures.join(", ")}</span> : null}
                    {v.notes.map((note, i) => (
                      <span key={i} className="text-[15px] whitespace-pre-line [overflow-wrap:anywhere]">
                        {note}
                      </span>
                    ))}
                    {v.procedures.length || v.notes.length ? null : <span className="text-[15px] text-[#5E6B7E]">Visit, no procedures recorded</span>}
                  </span>
                  <span className="text-sm text-[#46566B]">{v.dentistName ?? "—"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5E6B7E]">No procedures recorded yet. They appear here once visits are completed.</p>
          )}
        </InfoCard>
      ) : tab === "assessment" && assessment ? (
        <AssessmentView detail={assessment} editHref={assessmentEditHref} />
      ) : tab === "chart" && p.chart ? (
        <DentalChart chart={p.chart} dentition={dentition} selected={selectedTooth} links={chartLinks} />
      ) : (
        <>
          <div className={cn("grid gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-full", billing && "sm:grid-cols-2 xl:grid-cols-4")}>
            <StatTile tone="blue" label="Visits on record" value={p.visits ? String(p.visits.length) : "—"} note={p.visits ? (p.visits.length ? `Since ${formatDay(p.visits[p.visits.length - 1].occurredAt)}` : "No visits yet") : "Needs visit history access"} />
            <StatTile label="Last visit" value={lastVisit ? formatDay(lastVisit.occurredAt) : "—"} note={lastVisit?.dentistName ?? "No visits yet"} />
            <StatTile label="Next appointment" value={next ? formatDateTime(next.startsAt) : "—"} note={next ? [next.serviceName, next.dentistName].filter(Boolean).join(" · ") || "Booked" : "Nothing booked yet"} />
            {billing ? (
              <StatTile
                tone={billing.balance > 0 ? "amber" : undefined}
                label="Balance"
                value={peso(billing.balance)}
                note={billing.balance > 0 ? "To collect at the next visit" : `Billed ${peso(billing.totalBilled)} in total`}
              />
            ) : null}
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
            <div className="flex min-w-0 flex-col gap-4">
              <InfoCard title="Basic information">
                <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-5 gap-y-3.5">
                  <Field label="Full name" value={p.fullName} />
                  <Field label="Patient no." value={p.patientNo} />
                  <Field label="Birthday" value={p.dob ? `${formatDate(p.dob)} · ${age} yrs` : null} />
                  <Field label="Sex" value={labelOf(SEX_LABELS, p.sex)} />
                  {child ? null : <Field label="Civil status" value={labelOf(CIVIL_STATUS_LABELS, p.civilStatus)} />}
                  <Field label={child ? "School" : "Occupation"} value={p.occupation} />
                  <Field label="Mobile" value={p.phone} />
                  <Field label="Email" value={p.email} />
                  <Field label="Preferred app for messages" value={labelOf(CHANNEL_LABELS, p.preferredChannel)} />
                  <Field label="Clinic news and promos" value={p.marketingOptIn ? "Agreed" : "Not agreed"} />
                  <Field label="Primary attending dentist" value={p.primaryDentist?.name} />
                  <Field label="City" value={p.city} />
                  <Field label="Home address" value={p.address} wide />
                </dl>
              </InfoCard>

              {careTeam}

              <InfoCard
                title={BILLING_ENABLED ? (p.clinical ? "Clinical, coverage and emergency contact" : "Coverage and emergency contact") : p.clinical ? "Clinical and emergency contact" : "Emergency contact"}
              >
                <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-5 gap-y-3.5">
                  {p.clinical ? (
                    <>
                      <Field label="Allergies" value={allergies} alert={!!p.clinical.allergies} />
                      <Field label="Medical conditions" value={conditions === null ? "None reported" : conditions} alert={!!conditions} />
                      <Field label="Maintenance medicines" value={medicines} wide={BILLING_ENABLED} />
                    </>
                  ) : null}
                  {BILLING_ENABLED ? (
                    <>
                      <Field label="Coverage" value={p.payer?.name ?? "Self-pay"} />
                      <Field label="HMO member no." value={p.hmoMemberNo} />
                      <Field label="Senior citizen / PWD ID" value={p.scPwdId} />
                    </>
                  ) : null}
                  <Field
                    label={child ? "Parent / guardian" : "Emergency contact"}
                    value={p.emergencyContact ? [p.emergencyContact.name, p.emergencyContact.relationship].filter(Boolean).join(" · ") : null}
                  />
                  <Field label={child ? "Guardian mobile" : "Emergency mobile"} value={p.emergencyContact?.phone} />
                  <Field label={child ? "Guardian landline" : "Emergency landline"} value={p.emergencyContact?.landlineNa ? "No landline" : p.emergencyContact?.landline} />
                </dl>
              </InfoCard>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              {p.interestedIn?.treatments.length ? (
                <InfoCard title="Interested in" aside={<span className="text-xs text-[#5E6B7E]">{p.interestedIn.treatments.length}</span>}>
                  <ul className="flex flex-wrap gap-1.5">
                    {p.interestedIn.treatments.map((t, i) => (
                      <li key={t.id} className={cn("rounded-full border px-3 py-1 text-[13px] [overflow-wrap:anywhere]", i === 0 ? "border-[#1D5296] bg-[#E4EEFB]" : "border-[#D5DCE5] bg-white")}>
                        {t.name}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-[#5E6B7E]">
                    From their lead{p.interestedIn.won && p.interestedIn.closedAt ? ` · won ${formatDay(p.interestedIn.closedAt)}` : ""}
                  </p>
                </InfoCard>
              ) : null}
              <InfoCard title="Upcoming visits" aside={<span className="text-xs text-[#5E6B7E]">{p.upcoming.length}</span>}>
                {p.upcoming.length ? (
                  <ul className="flex flex-col gap-2.5">
                    {p.upcoming.map((a) => (
                      <li key={a.id}>
                        <Link href={`/calendar?date=${clinicDateOf(a.startsAt)}&appt=${a.id}`} className="flex flex-col rounded-xl p-1 hover:bg-[#F4F6F9]">
                          <span className="text-sm">{a.serviceName ?? "Appointment"}</span>
                          <span className="text-xs text-[#5E6B7E]">{[formatDateTime(a.startsAt), a.dentistName].filter(Boolean).join(" · ")}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#5E6B7E]">Nothing booked yet.</p>
                )}
              </InfoCard>
              {p.visits ? (
                <InfoCard title="Recent procedures">
                  {p.visits.length ? (
                    <ul className="flex flex-col gap-2.5">
                      {p.visits.slice(0, RECENT_VISITS).map((v) => (
                        <li key={v.id} className="flex flex-col">
                          <span className="line-clamp-2 text-sm">{v.procedures.join(", ") || v.notes.join(" · ") || "Visit"}</span>
                          <span className="text-xs text-[#5E6B7E]">{[formatDay(v.occurredAt), v.dentistName].filter(Boolean).join(" · ")}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#5E6B7E]">No procedures recorded yet.</p>
                  )}
                  <Link href={tabHref("history")} className="text-xs text-[#1D5296] underline">
                    Full procedure history
                  </Link>
                </InfoCard>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
