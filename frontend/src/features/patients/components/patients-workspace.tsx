import Link from "next/link";
import { Plus } from "lucide-react";
import { PATIENT_FILTERS } from "@backend/features/patients/patient.schema";
import { getPatientBilling } from "@backend/features/billing/billing.service";
import { getPatientFile, getPatientFilterCounts, getPatientFormOptions, listPatients } from "@backend/features/patients/patients.service";
import { getToothDetail } from "@backend/features/dental-chart/dental-chart.service";
import { getAssessment } from "@backend/features/assessments/assessment.service";
import { getCareTeam } from "@backend/features/care-team/care-team.service";
import { DENTITIONS, dentitionForAge, isTooth, type Dentition } from "@backend/features/dental-chart/teeth";
import { ageFrom } from "@/config/clinic";
import type { PatientFilter } from "@backend/features/patients/patients.types";
import { can, recordScope, type AuthUser } from "@backend/lib/authorization";
import { PatientFile, type PatientTab } from "./patient-file";
import { PatientList, patientsHref, type PatientListQuery } from "./patient-list";
import { ToothPanel } from "./tooth-panel";
import { AssessmentDialog } from "./assessment-dialog";
import { PatientDialog } from "./patient-dialog";
import { CareTeamCard } from "./care-team-card";
import { BackToList, ListScreen } from "@/components/shared/master-detail";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const MAX_PAGE = 10_000;
const MAX_SEARCH = 100;

export interface PatientsSearchParams {
  q?: string;
  filter?: string;
  page?: string;
  tab?: string;
  /** FDI number of the tooth whose record is open. */
  tooth?: string;
  /** Teeth shown on the chart when staff switch away from the age default. */
  teeth?: string;
  /** "1" opens the edit dialog over the file. */
  edit?: string;
  /** "1" opens the new-patient dialog over the list. */
  new?: string;
  /** "1" opens the assessment editor on the assessment tab. */
  assess?: string;
}

function queryFrom(params: PatientsSearchParams): PatientListQuery {
  const filter = (PATIENT_FILTERS as readonly string[]).includes(params.filter ?? "") ? (params.filter as PatientFilter) : "all";
  const page = Math.min(MAX_PAGE, Math.max(1, Math.floor(Number(params.page)) || 1));
  return { q: params.q?.trim().slice(0, MAX_SEARCH) || undefined, filter, page };
}

/** The Patients screen: searchable list on the left, the selected patient's file on the right. */
export async function PatientsWorkspace({ user, params, selectedId }: { user: AuthUser; params: PatientsSearchParams; selectedId?: string }) {
  const query = queryFrom(params);
  const [result, counts] = await Promise.all([
    listPatients(user, { search: query.q, filter: query.filter, page: query.page, pageSize: PAGE_SIZE }),
    getPatientFilterCounts(user),
  ]);
  const fileId = selectedId ?? result.items[0]?.id;
  const patient = fileId ? await getPatientFile(user, fileId) : null;
  // Desktop pre-opens the first patient beside the list; below lg only a chosen patient gets its own screen.
  const opened = !!selectedId && !!patient;
  const billing = patient ? await getPatientBilling(user, patient.id) : null;
  const tab: PatientTab =
    params.tab === "history" && patient?.visits ? "history"
    : params.tab === "assessment" && patient?.clinical ? "assessment"
    : params.tab === "chart" && patient?.chart ? "chart"
    : "profile";

  const tabHref = (id: string) => (t: PatientTab) => {
    const href = patientsHref(`/patients/${id}`, query);
    return t === "profile" ? href : `${href}${href.includes("?") ? "&" : "?"}tab=${t}`;
  };

  const chosenView = (DENTITIONS as readonly string[]).includes(params.teeth ?? "") ? (params.teeth as Dentition) : undefined;
  const dentition = chosenView ?? dentitionForAge(patient ? ageFrom(patient.dob) : null);
  const tooth = patient?.chart && params.tooth && isTooth(params.tooth) ? params.tooth : undefined;
  const toothDetail = patient && tooth ? await getToothDetail(user, patient.id, tooth) : null;
  const editing = !!patient && params.edit === "1" && can(user, "patients.update");
  const adding = params.new === "1" && can(user, "patients.create");
  const careTeam = patient && tab === "profile" ? await getCareTeam(user, patient.id) : null;
  const formOptions = editing || adding || careTeam?.canManage ? await getPatientFormOptions(user) : null;
  // The list as it is now, so opening and closing the new-patient dialog keeps the search, filter and page.
  const listParams = new URLSearchParams(Object.entries({ q: params.q, filter: params.filter, page: params.page }).filter((e): e is [string, string] => !!e[1]));
  const listHref = (extra: Record<string, string> = {}) => {
    const next = new URLSearchParams(listParams);
    for (const [k, v] of Object.entries(extra)) next.set(k, v);
    const query = next.toString();
    return `${opened && patient ? `/patients/${patient.id}` : "/patients"}${query ? `?${query}` : ""}`;
  };
  const assessment = patient && tab === "assessment" ? await getAssessment(user, patient.id) : null;
  const canAssess = can(user, "patients.medical.update");
  const assessing = !!assessment && canAssess && params.assess === "1";

  // File links keep the list query, the open tab and the chosen chart view; tooth and edit open their dialogs.
  const fileHref = (id: string, patch: { tooth?: string; teeth?: Dentition; edit?: boolean }) => {
    const href = patientsHref(`/patients/${id}`, query);
    const extra = new URLSearchParams();
    if (tab !== "profile") extra.set("tab", tab);
    const teeth = patch.teeth ?? chosenView;
    if (teeth) extra.set("teeth", teeth);
    if (patch.tooth) extra.set("tooth", patch.tooth);
    if (patch.edit) extra.set("edit", "1");
    const qs = extra.toString();
    return qs ? `${href}${href.includes("?") ? "&" : "?"}${qs}` : href;
  };

  return (
    <div className="flex flex-col gap-4 overflow-x-clip">
      {opened ? <BackToList href={patientsHref("/patients", query)} label="Patients" className="lg:hidden" /> : null}
      <div className={cn("flex flex-wrap items-end justify-between gap-3", opened && "max-lg:hidden")}>
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-tight font-normal tracking-[-0.01em] sm:text-[34px]">Patients</h1>
          <p className="text-[13px] text-[#5E6B7E]">
            {counts.all} patient {counts.all === 1 ? "profile" : "profiles"} · personal details, procedure history and dental charts · {counts.birthdays}{" "}
            {counts.birthdays === 1 ? "birthday" : "birthdays"} this month
          </p>
        </div>
        {can(user, "patients.create") ? (
          <div className="flex flex-wrap gap-2">
            <Link href={listHref({ new: "1" })} scroll={false} className="fill-orange inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium text-[#0E2A47] hover:brightness-105">
              <Plus className="size-4" aria-hidden />
              New patient
            </Link>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] lg:items-start">
        <div className={cn("min-w-0", opened && "max-lg:hidden")}>
          <ListScreen singleScreen="(width < 64rem)" returnClass="max-lg:screen-in-left">
            <PatientList result={result} counts={counts} query={query} selectedId={patient?.id} />
          </ListScreen>
        </div>
        {patient ? (
          <div className={cn("min-w-0", opened ? "max-lg:screen-in-right" : "max-lg:hidden")}>
          <PatientFile
            patient={patient}
            tab={tab}
            tabHref={tabHref(patient.id)}
            canEdit={can(user, "patients.update")}
            canBook={can(user, "appointments.create")}
            billing={billing}
            dentition={dentition}
            selectedTooth={tooth}
            chartLinks={{ tooth: (t) => fileHref(patient.id, { tooth: t }), view: (d) => fileHref(patient.id, { teeth: d }) }}
            editHref={fileHref(patient.id, { edit: true })}
            assessment={assessment}
            assessmentEditHref={canAssess ? `${tabHref(patient.id)("assessment")}&assess=1` : undefined}
            careTeam={careTeam ? <CareTeamCard patientId={patient.id} team={careTeam} dentists={formOptions?.dentists ?? null} categories={formOptions?.serviceCategories ?? []} /> : null}
          />
          </div>
        ) : (
          <section className="glass-card rounded-[24px] p-10 text-center text-sm text-[#5E6B7E] max-lg:hidden">
            {counts.all ? "Pick a patient from the list." : "No patients yet. Add the first one with New patient."}
          </section>
        )}
      </div>

      {patient && toothDetail ? (
        <ToothPanel key={toothDetail.tooth} patientId={patient.id} patientName={patient.fullName} detail={toothDetail} canUpdate={can(user, "treatments.update")} closeHref={fileHref(patient.id, {})} />
      ) : null}
      {patient && assessment && assessing ? (
        <AssessmentDialog patientId={patient.id} patientName={patient.fullName} detail={assessment} closeHref={tabHref(patient.id)("assessment")} />
      ) : null}
      {editing && formOptions ? (
        <PatientDialog
          patient={patient}
          options={formOptions}
          selfDentistId={recordScope(user).assigneeId ?? null}
          canEditClinical={can(user, "patients.medical.update")}
          closeHref={fileHref(patient.id, {})}
        />
      ) : adding && formOptions ? (
        <PatientDialog
          patient={null}
          options={formOptions}
          selfDentistId={recordScope(user).assigneeId ?? null}
          canEditClinical={can(user, "patients.medical.update")}
          closeHref={listHref()}
        />
      ) : null}
    </div>
  );
}
