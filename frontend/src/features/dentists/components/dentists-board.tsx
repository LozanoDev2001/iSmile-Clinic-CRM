import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, CalendarPlus } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { cn } from "@/lib/utils";
import { formatShortDate } from "@/features/appointments/calendar-state";
import type { DentistDetail, DentistsBoard as Board } from "@backend/features/dentists/dentists.types";
import type { InviteOptions } from "@backend/features/users/users.types";
import { DentistDirectory } from "./dentist-directory";
import { InviteDentistButton } from "./invite-dentist-button";
import { OverviewPanel, PatientsPanel, ProfilePanel, SchedulePanel, ServicesPanel, type PanelProps } from "./dentist-panels";
import {
  DENTIST_TABS,
  TAB_LABELS,
  boardHref,
  cardClass,
  focusRing,
  outlineButtonClass,
  plural,
  primaryButtonClass,
  type BoardLocation,
  type DentistTab,
} from "./dentists-ui";

const PANELS: Record<DentistTab, (props: PanelProps) => ReactNode> = {
  overview: OverviewPanel,
  schedule: SchedulePanel,
  profile: ProfilePanel,
  services: ServicesPanel,
  patients: PatientsPanel,
};

function Availability({ dentist: d }: { dentist: DentistDetail }) {
  const takes = d.profile?.takesAppointments;
  const label = d.profile ? (takes ? "Accepting appointments" : "Not taking appointments") : "Clinical profile not set up";
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium">
      <span className={cn("size-2.5 rounded-full", takes ? "bg-[#1E9E62]" : "bg-[#C3CCD8]")} aria-hidden />
      {label}
    </span>
  );
}

function ProfileHeader({ dentist: d, location, bookHref }: PanelProps) {
  const subtitle = [d.designation ?? "Designation not set", d.profile?.recognisedSpecialty].filter(Boolean).join(" · ");
  return (
    <section aria-label="Dentist summary" className={cn(cardClass, "flex flex-wrap items-center gap-x-6 gap-y-5 p-6")}>
      <Avatar name={d.name} letters={2} className="size-16 text-xl" />
      <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
        <h2 className="text-[26px] leading-tight font-semibold">{d.name}</h2>
        <p className="text-[15px] text-[#64748B]">{subtitle}</p>
        <Availability dentist={d} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href={`/calendar?date=${location.date}`} className={outlineButtonClass}>
          <CalendarDays className="size-4" aria-hidden />
          Open calendar
        </Link>
        {bookHref ? (
          <Link href={bookHref} className={primaryButtonClass}>
            <CalendarPlus className="size-4" aria-hidden />
            Book visit
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function MetricCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={cn(cardClass, "flex min-w-0 flex-col gap-2 p-6")}>
      <span className="text-[13px] font-medium text-[#64748B]">{label}</span>
      <span className="text-[32px] leading-none font-semibold tabular-nums">{value}</span>
      <span className="truncate text-[13px] text-[#64748B]">{note}</span>
    </div>
  );
}

function Metrics({ dentist: d, date }: { dentist: DentistDetail; date: string }) {
  const active = d.appointments.filter((a) => a.status !== "no_show");
  const done = active.filter((a) => a.status === "completed").length;
  const noShows = d.appointments.length - active.length;
  return (
    <div className="grid gap-5 sm:grid-cols-3">
      <MetricCard label="Appointments" value={String(active.length)} note={noShows ? `${plural(noShows, "no-show")} not counted` : `On ${formatShortDate(date)}`} />
      <MetricCard label="Completed" value={String(done)} note={active.length ? `${active.length - done} still to go` : "Nothing booked"} />
      <MetricCard
        label="Patients"
        value={d.patientCount !== null ? String(d.patientCount) : "—"}
        note={d.primaryPatientCount !== null ? `${d.primaryPatientCount} as primary attending dentist` : "Needs patient access"}
      />
    </div>
  );
}

function Tabs({ tabs, location }: { tabs: DentistTab[]; location: BoardLocation }) {
  return (
    <nav aria-label="Dentist sections" className="flex gap-2 overflow-x-auto border-b border-[#E1E7EF]">
      {tabs.map((tab) => {
        const active = tab === location.tab;
        return (
          <Link
            key={tab}
            href={boardHref({ ...location, tab })}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-12 shrink-0 items-center rounded-t-lg border-b-2 px-4 text-[15px] font-medium transition-colors duration-150 motion-reduce:transition-none",
              focusRing,
              active ? "border-[#205B99] text-[#205B99]" : "border-transparent text-[#64748B] hover:text-[#17334E]",
            )}
          >
            {TAB_LABELS[tab]}
          </Link>
        );
      })}
    </nav>
  );
}

function DentistWorkspace({ dentist: d, location, canBook }: { dentist: DentistDetail; location: BoardLocation; canBook: boolean }) {
  const tabs = DENTIST_TABS.filter((t) => t !== "patients" || d.patients !== null);
  const current = { ...location, tab: tabs.includes(location.tab) ? location.tab : "overview" } satisfies BoardLocation;
  const bookHref = canBook ? `/calendar?date=${location.date}&form=new&dentist=${d.id}` : null;
  const Panel = PANELS[current.tab];
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ProfileHeader dentist={d} location={current} bookHref={bookHref} />
      <Metrics dentist={d} date={location.date} />
      <div className="flex min-w-0 flex-col gap-6">
        <Tabs tabs={tabs} location={current} />
        <Panel dentist={d} location={current} bookHref={bookHref} />
      </div>
    </div>
  );
}

export function DentistsBoard({ board, tab, canBook, inviteOptions }: { board: Board; tab: DentistTab; canBook: boolean; inviteOptions: InviteOptions | null }) {
  const location: BoardLocation = { dentist: board.selected?.id, date: board.date, tab };
  return (
    <div className="flex flex-col gap-8 text-[#17334E]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.01em]">Dentists</h1>
          <p className="text-[15px] text-[#64748B]">Manage your dental team, appointments, services and patients.</p>
        </div>
        {inviteOptions ? <InviteDentistButton options={inviteOptions} /> : null}
      </header>

      {board.selected ? (
        <div className="grid gap-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start 2xl:grid-cols-[248px_minmax(0,1fr)]">
          <DentistDirectory dentists={board.dentists} location={location} />
          <DentistWorkspace dentist={board.selected} location={location} canBook={canBook} />
        </div>
      ) : (
        <section className={cn(cardClass, "flex flex-col items-center gap-2 px-6 py-16 text-center")}>
          <p className="text-base font-semibold">No active dentists yet</p>
          <p className="text-sm text-[#64748B]">
            Add one in{" "}
            <Link href="/settings/team" className={cn("text-[#205B99] underline underline-offset-4", focusRing)}>
              Settings → Team &amp; roles
            </Link>
            .
          </p>
        </section>
      )}
    </div>
  );
}
