import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, Plus, Target, UsersRound, type LucideIcon } from "lucide-react";
import { z } from "zod";
import { AccessDenied } from "@/components/shared/access-denied";
import { Avatar } from "@/components/shared/avatar";
import { BackToList, ListScreen } from "@/components/shared/master-detail";
import { ContactDirectory, type DirectoryFilter } from "@/features/contacts/components/contact-directory";
import { ContactForm } from "@/features/contacts/components/contact-form";
import { CONTACT_TYPE_LABELS } from "@/features/contacts/contact-labels";
import { CHANNEL_LABELS, labelOf } from "@/features/patients/format";
import { STAGE_META } from "@/features/leads/format";
import { cn } from "@/lib/utils";
import { getContact, listContacts } from "@backend/features/contacts/contacts.service";
import type { ContactDetail, ContactType } from "@backend/features/contacts/contacts.types";
import type { LeadStage } from "@backend/features/leads/leads.types";
import { can, pageCan } from "@backend/lib/authorization";
import { isAppError } from "@backend/lib/errors/app-error";
import { BILLING_ENABLED } from "@backend/config/features";

export const metadata: Metadata = { title: "Contacts" };

const FILTERS: { id: ContactType | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "patient", label: "Patients" },
  { id: "lead", label: "Leads" },
  { id: "guardian", label: "Guardians" },
  { id: "partner", label: "Partners" },
];

const BADGE = "inline-flex h-5 items-center rounded-md px-1.5 text-[11px] font-medium";
const LEAD_STATUS_BADGE = { open: "bg-[#e8f0fb] text-report-blue", won: "bg-[#e3f4ec] text-report-positive", lost: "bg-report-head text-report-muted" } as const;
const PANEL_NOTE = "flex flex-1 items-center justify-center rounded-xl border border-report-border bg-white p-10 text-center text-sm text-report-muted";

interface ContactsSearchParams {
  type?: string;
  q?: string;
  id?: string;
  new?: string;
}

export default async function ContactsPage({ searchParams }: { searchParams: Promise<ContactsSearchParams> }) {
  const { user, allowed } = await pageCan("contacts.read");
  if (!allowed) return <AccessDenied />;
  const params = await searchParams;
  const list = await listContacts(user, { type: params.type, search: params.q, page: 1 });
  const canCreate = can(user, "contacts.update") && list.types.includes("partner");
  const creating = params.new === "1" && canCreate;
  const requestedId = z.uuid().safeParse(params.id).success ? params.id : undefined;
  const selectedId = creating ? undefined : (requestedId ?? list.items[0]?.id);
  const contact = selectedId ? await getContact(user, selectedId).catch((e) => (isAppError(e) && e.code === "NOT_FOUND" ? null : Promise.reject(e))) : null;
  const type = FILTERS.find((f) => f.id === params.type)?.id ?? "all";
  const href = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { type: type === "all" ? undefined : type, q: params.q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    return next.toString();
  };
  const listQuery = href({});
  const listHref = listQuery ? `/contacts?${listQuery}` : "/contacts";
  // On phones the list and the profile are separate screens; a profile opens only when one was picked.
  const detailOpen = creating || requestedId !== undefined;
  const filters: DirectoryFilter[] = FILTERS.filter((f) => f.id === "all" || list.types.includes(f.id)).map((f) => {
    const qs = href({ type: f.id === "all" ? undefined : f.id });
    return { ...f, href: qs ? `/contacts?${qs}` : "/contacts" };
  });

  let profile: ReactNode;
  if (creating) {
    profile = (
      <ContactForm
        contact={null}
        canEdit
        header={
          <div className="flex flex-col gap-1">
            <h2 className="text-[22px] font-semibold text-report-navy">New contact</h2>
            <p className="text-[13px] text-report-muted">{BILLING_ENABLED ? "For HMO coordinators, labs, suppliers and other partners." : "For labs, suppliers and other partners."} Patients are added in Patients, and enquiries in Leads.</p>
          </div>
        }
      />
    );
  } else if (contact) {
    profile = <ContactForm key={contact.id} contact={contact} canEdit={can(user, "contacts.update")} header={<ProfileHeader contact={contact} />} related={<RelatedRecords contact={contact} canOpenLeads={can(user, "leads.read")} />} />;
  } else {
    profile = <p className={PANEL_NOTE}>{requestedId ? "This contact is no longer available. Pick another from the directory." : list.total ? "Pick a contact from the directory." : "No contacts to show yet."}</p>;
  }

  return (
    <div data-fills-viewport="workspace" className="flex min-w-0 flex-col gap-4 workspace:min-h-0 workspace:flex-1">
      <div className={cn("flex flex-wrap items-end justify-between gap-3", detailOpen && "max-lg:hidden")}>
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.01em] text-report-navy sm:text-[30px]">Contacts</h1>
          <p className="text-[13px] text-report-muted sm:text-sm">Everyone who has contacted the clinic: patients, leads, guardians and partners.</p>
        </div>
        {canCreate ? (
          <Link href={`/contacts?${href({ new: "1" })}`} scroll={false} className="fill-orange inline-flex h-11 items-center gap-2 rounded-[10px] px-5 text-sm font-semibold text-report-navy hover:brightness-105">
            <Plus className="size-4" aria-hidden />
            New contact
          </Link>
        ) : null}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[clamp(300px,26vw,360px)_minmax(0,1fr)] workspace:min-h-0 workspace:flex-1 workspace:grid-rows-[minmax(0,1fr)] workspace:overflow-hidden">
        <ListScreen singleScreen="(width < 64rem)" returnClass="max-lg:screen-in-left" className={cn("flex flex-col lg:min-h-0", detailOpen && "max-lg:hidden")}>
          <ContactDirectory key={listQuery} items={list.items} total={list.total} pageSize={list.pageSize} type={type} search={params.q} filters={filters} selectedId={contact?.id} listQuery={listQuery} />
        </ListScreen>
        <div className={cn("flex min-w-0 flex-col gap-3 lg:min-h-0", !detailOpen && "max-lg:hidden")}>
          <BackToList href={listHref} label="Back to contacts" className="self-start lg:hidden" />
          {profile}
        </div>
      </div>
    </div>
  );
}

function ProfileHeader({ contact }: { contact: ContactDetail }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={contact.fullName} letters={2} className="size-[52px] shrink-0 text-base" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="truncate text-[22px] leading-tight font-semibold text-report-navy">{contact.fullName}</h2>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-report-muted">
          <span className={cn(BADGE, "bg-report-head text-report-navy")}>{CONTACT_TYPE_LABELS[contact.contactType]}</span>
          <span>{contact.preferredChannel ? `Prefers ${labelOf(CHANNEL_LABELS, contact.preferredChannel)}` : "Preferred app not known"}</span>
        </div>
      </div>
      {contact.patientId ? (
        <Link href={`/patients/${contact.patientId}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-report-border px-3.5 text-sm font-medium text-report-navy hover:bg-report-head">
          <FileText className="size-4" aria-hidden />
          Patient file {contact.patientNo}
        </Link>
      ) : null}
    </div>
  );
}

function RecordRow({ icon: Icon, title, detail, badge, href, action }: { icon: LucideIcon; title: string; detail?: string; badge?: ReactNode; href?: string; action: string }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border border-report-border p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#e8f0fb] text-report-blue">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-report-navy">{title}</span>
          {badge}
        </span>
        {detail ? <span className="truncate text-xs text-report-muted">{detail}</span> : null}
      </span>
      {href ? (
        <Link href={href} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-report-border bg-white px-3 text-[13px] font-medium text-report-navy hover:border-report-light-blue hover:bg-[#f4f7fb] focus-visible:outline-2 focus-visible:outline-report-blue">
          {action}
          <ArrowUpRight className="size-3.5 text-report-blue" aria-hidden />
        </Link>
      ) : null}
    </li>
  );
}

const DATE = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" });

function RelatedRecords({ contact, canOpenLeads }: { contact: ContactDetail; canOpenLeads: boolean }) {
  const count = contact.leads.length + contact.guardianOf.length;
  return (
    <section aria-label="Related records" className="flex min-w-0 flex-col gap-3 2xl:border-l 2xl:border-report-border 2xl:pl-6">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-report-navy">
        Related records
        {count ? <span className="rounded-full bg-report-head px-2 text-xs font-medium text-report-muted">{count}</span> : null}
      </h3>
      {count ? (
        <ul className="flex flex-col gap-2">
          {contact.leads.map((l) => {
            const status = l.status === "open" ? (STAGE_META[l.stage as LeadStage]?.label ?? l.stage) : l.status === "won" ? "Won" : "Terminated";
            return (
              <RecordRow
                key={l.id}
                icon={Target}
                title="Linked lead"
                detail={`Created ${DATE.format(l.createdAt)}`}
                badge={<span className={cn(BADGE, LEAD_STATUS_BADGE[l.status as keyof typeof LEAD_STATUS_BADGE] ?? LEAD_STATUS_BADGE.lost)}>{status}</span>}
                href={canOpenLeads ? `/leads?lead=${l.id}` : undefined}
                action="Open lead"
              />
            );
          })}
          {contact.guardianOf.map((g) => (
            <RecordRow key={g.patientId} icon={UsersRound} title={`Guardian for ${g.name}`} detail={[g.patientNo, g.relationship].filter(Boolean).join(" · ")} href={`/patients/${g.patientId}`} action="Open patient" />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg bg-report-head px-4 py-3 text-[13px] text-report-muted">No linked leads or patients.</p>
      )}
    </section>
  );
}
